// src/protocol/txCoalescer.ts
/**
* Latest-Value-Wins Coalescing TX Queue + Bidirectional Touch-Lockout Echo Guard.
*
* Solves two critical Allen & Heath Qu TCP 51325 sync failures:
*  1. Browser pointer/slider drags fire 60-120 events/sec, overflowing the Qu's ~3ms TCP
*     command intake buffer. Continuous parameters (faders, EQ, comp, sends, pan) coalesce
*     so only the freshest value per (channel, param) is dispatched every `paceMs`, while
*     discrete switches (Mute, PAFL, +48V, Polarity, Bypass) always deliver in strict FIFO order.
*  2. Echo-Guard Touch Lockout prevents motorized fader chatter when the physical desk echoes
*     an in-flight parameter back while the user's finger is still dragging it, yet automatically
*     yields during explicit bulk Pull-from-Desk state dumps.
*/
var QuTxCoalescer = class {
	constructor(onDispatch, paceMs = 4) {
		this.discreteQueue = [];
		this.continuousMap = /* @__PURE__ */ new Map();
		this.continuousOrder = [];
		this.timer = null;
		this.lastDispatchMs = 0;
		this.totalEnqueued = 0;
		this.totalCoalesced = 0;
		this.totalDispatched = 0;
		this.onDispatch = onDispatch;
		this.paceMs = Math.max(1, paceMs);
	}
	enqueue(event, bytes, nowMs = Date.now()) {
		this.totalEnqueued += 1;
		const key = getControlLockKey(event);
		const item = {
			key,
			event,
			bytes
		};
		if (key === null) this.discreteQueue.push(item);
		else {
			if (this.continuousMap.has(key)) this.totalCoalesced += 1;
			else this.continuousOrder.push(key);
			this.continuousMap.set(key, item);
		}
		this.schedulePump(nowMs);
	}
	pendingCount() {
		return this.discreteQueue.length + this.continuousOrder.length;
	}
	/** Synchronously pops the next item to transmit (useful for deterministic unit tests & ticks). */
	popNext() {
		if (this.discreteQueue.length > 0) return this.discreteQueue.shift() ?? null;
		while (this.continuousOrder.length > 0) {
			const k = this.continuousOrder.shift();
			const item = this.continuousMap.get(k);
			if (item) {
				this.continuousMap.delete(k);
				return item;
			}
		}
		return null;
	}
	/** Drains all queued packets immediately (for tests or shutdown). */
	flushAll() {
		if (this.timer !== null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		const dispatched = [];
		let next = this.popNext();
		while (next) {
			this.totalDispatched += 1;
			this.onDispatch(next);
			dispatched.push(next);
			next = this.popNext();
		}
		return dispatched;
	}
	clear() {
		if (this.timer !== null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		this.discreteQueue.length = 0;
		this.continuousOrder.length = 0;
		this.continuousMap.clear();
	}
	schedulePump(nowMs) {
		if (this.timer !== null) return;
		const elapsed = nowMs - this.lastDispatchMs;
		const delay = elapsed >= this.paceMs ? 0 : this.paceMs - elapsed;
		if (delay === 0) {
			this.pumpOnce(nowMs);
			if (this.pendingCount() > 0) this.timer = setTimeout(() => {
				this.timer = null;
				this.schedulePump(Date.now());
			}, this.paceMs);
		} else this.timer = setTimeout(() => {
			this.timer = null;
			this.pumpOnce(Date.now());
			if (this.pendingCount() > 0) this.schedulePump(Date.now());
		}, delay);
	}
	pumpOnce(nowMs) {
		const next = this.popNext();
		if (!next) return;
		this.lastDispatchMs = nowMs;
		this.totalDispatched += 1;
		this.onDispatch(next);
	}
};
/**
* Bidirectional Echo-Guard & Touch-Lockout Tracker.
*/
var EchoGuard = class {
	constructor() {
		this.locks = /* @__PURE__ */ new Map();
		this.blockedEchoCount = 0;
		this.pullOverrideActive = false;
	}
	markLocalTouch(lockKey, holdMs = 240, nowMs = Date.now()) {
		if (!lockKey) return;
		this.locks.set(lockKey, nowMs + holdMs);
	}
	shouldBlockRemote(lockKey, isBulkSync = false, nowMs = Date.now()) {
		if (isBulkSync || this.pullOverrideActive || !lockKey) return false;
		const expiry = this.locks.get(lockKey);
		if (expiry === void 0) return false;
		if (nowMs <= expiry) {
			this.blockedEchoCount += 1;
			return true;
		}
		this.locks.delete(lockKey);
		return false;
	}
};
