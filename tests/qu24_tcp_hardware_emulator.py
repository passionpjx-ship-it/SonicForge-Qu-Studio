#!/usr/bin/env python3
"""Independent, spec-strict Allen & Heath Qu-24 Firmware V1.9+ Hardware Wire Emulator.

Derived directly from the official Allen & Heath Qu Mixer MIDI Protocol V1.9+ (ISS.2)
specification (TCP port 51325 + UDP port 51320 discovery). Zero code is imported from
sonicforge_qu_desktop.py or allen_heath_qu_bridge_v2.py.

CLI example:
    python3 tests/qu24_tcp_hardware_emulator.py --host 127.0.0.1 --port 51325 --udp-port 51320 --midi-ch 4 --fw 1.9
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import random
import signal
import socket
import struct
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Sequence, Set, Tuple

LOGGER = logging.getLogger("qu24_emulator")

# Official Allen & Heath SysEx prefix (excluding trailing MIDI channel byte):
# F0 00 00 1A 50 11 01 00 <0N|7F>
AH_SYSEX_PREFIX = bytes([0xF0, 0x00, 0x00, 0x1A, 0x50, 0x11, 0x01, 0x00])
QU24_BOX_ID = 0x02

# Official Qu-24 Channel numbers (CH: CC 99 / Note Mute / SysEx Name)
FX_SEND_BYTES: Tuple[int, ...] = (0x00, 0x01, 0x02, 0x03)
FX_RET_BYTES: Tuple[int, ...] = (0x08, 0x09, 0x0A, 0x0B)
DCA_BYTES: Tuple[int, ...] = (0x10, 0x11, 0x12, 0x13)
MONO_INPUT_BYTES: Tuple[int, ...] = tuple(range(0x20, 0x38))  # 24 mono inputs (CH1..CH24)
STEREO_INPUT_BYTES: Tuple[int, ...] = (0x40, 0x41, 0x42)  # ST1..ST3
MUTE_GRP_BYTES: Tuple[int, ...] = (0x50, 0x51, 0x52, 0x53)
MONO_MIX_BYTES: Tuple[int, ...] = (0x60, 0x61, 0x62, 0x63)  # Mix 1..4
STEREO_MIX_BYTES: Tuple[int, ...] = (0x64, 0x65, 0x66)  # Mix 5-6, 7-8, 9-10
MAIN_LR_BYTE: int = 0x67
GROUP_BYTES: Tuple[int, ...] = (0x68, 0x69)  # Grp 1-2, Grp 3-4 on Qu-24
MATRIX_BYTES: Tuple[int, ...] = (0x6C, 0x6D)  # MTX 1-2, MTX 3-4 on Qu-24

ALL_BUS_BYTES: Tuple[int, ...] = (
    MONO_MIX_BYTES + STEREO_MIX_BYTES + (MAIN_LR_BYTE,) + GROUP_BYTES + MATRIX_BYTES + FX_SEND_BYTES
)
ALL_GEQ_BUS_BYTES: Tuple[int, ...] = (
    MONO_MIX_BYTES + STEREO_MIX_BYTES + (MAIN_LR_BYTE,) + GROUP_BYTES + MATRIX_BYTES
)
ALL_NAMED_BYTES: Tuple[int, ...] = (
    MONO_INPUT_BYTES + STEREO_INPUT_BYTES + FX_RET_BYTES + DCA_BYTES + ALL_BUS_BYTES
)
ALL_KNOWN_CH_BYTES: Set[int] = set(ALL_NAMED_BYTES) | set(MUTE_GRP_BYTES)

# Official SEND_LEVEL (0x20), MIX_PRE_POST (0x50) destination index VX
VALID_SEND_VX: Set[int] = set(range(0x00, 0x07)) | set(range(0x08, 0x0C)) | {0x0C, 0x0D} | set(range(0x10, 0x14))
# Official MIX_ASSIGN (0x55) also permits 0x07 (LR) in V1.9+ spec page 5; still rejects 0x60..0x6F.
VALID_MIX_ASSIGN_VX: Set[int] = VALID_SEND_VX | {0x07}
# Official PAN (0x16) VX: Mix 5-6/7-8/9-10/LR, Grp 1-2..7-8, MTX 1-2/3-4
VALID_PAN_VX: Set[int] = {0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D}

# NRPN parameter IDs (CC 98)
NRPN_PEQ_LF_GAIN = 0x01
NRPN_PEQ_LF_FREQ = 0x02
NRPN_PEQ_LF_WIDTH = 0x03
NRPN_PEQ_LF_TYPE = 0x04
NRPN_PEQ_LM_GAIN = 0x05
NRPN_PEQ_LM_FREQ = 0x06
NRPN_PEQ_LM_WIDTH = 0x07
NRPN_PEQ_LM_TYPE_INVALID = 0x08
NRPN_PEQ_HM_GAIN = 0x09
NRPN_PEQ_HM_FREQ = 0x0A
NRPN_PEQ_HM_WIDTH = 0x0B
NRPN_PEQ_HM_TYPE_INVALID = 0x0C
NRPN_PEQ_HF_GAIN = 0x0D
NRPN_PEQ_HF_FREQ = 0x0E
NRPN_PEQ_HF_WIDTH = 0x0F
NRPN_PEQ_HF_TYPE = 0x10
NRPN_PEQ_IN = 0x11
NRPN_USB_SOURCE = 0x12
NRPN_HPF_FREQ = 0x13
NRPN_HPF_IN = 0x14
NRPN_PAN = 0x16
NRPN_FADER = 0x17
NRPN_LR_ASSIGN = 0x18
NRPN_PREAMP_GAIN = 0x19
NRPN_SEND_LEVEL = 0x20
NRPN_DCA_ASSIGN = 0x40
NRPN_GATE_ATTACK = 0x41
NRPN_GATE_RELEASE = 0x42
NRPN_GATE_HOLD = 0x43
NRPN_GATE_THRESH = 0x44
NRPN_GATE_DEPTH = 0x45
NRPN_GATE_IN = 0x46
NRPN_FX_DELAY_MSB = 0x48
NRPN_FX_DELAY_LSB = 0x49
NRPN_MIX_PRE_POST = 0x50
NRPN_PAFL = 0x51
NRPN_USB_TRIM = 0x52
NRPN_ST_TRIM = 0x54
NRPN_MIX_ASSIGN = 0x55
NRPN_PREAMP_SOURCE = 0x57
NRPN_DSNAKE_GAIN = 0x58
NRPN_DSNAKE_PAD = 0x59
NRPN_DSNAKE_48V = 0x5A
NRPN_MUTE_GRP_ASSIGN = 0x5C
NRPN_DSNAKE_PATCH = 0x5D
NRPN_GROUP_MODE = 0x5E
NRPN_REMOTE_SHUTDOWN = 0x5F
NRPN_COMP_TYPE = 0x61
NRPN_COMP_ATTACK = 0x62
NRPN_COMP_RELEASE = 0x63
NRPN_COMP_KNEE = 0x64
NRPN_COMP_RATIO = 0x65
NRPN_COMP_THRESH = 0x66
NRPN_COMP_MAKEUP = 0x67
NRPN_COMP_IN = 0x68
NRPN_PHANTOM_48V = 0x69
NRPN_POLARITY = 0x6A
NRPN_INSERT_IN = 0x6B
NRPN_DELAY_TIME = 0x6C
NRPN_DELAY_IN = 0x6D
NRPN_GEQ_GAIN = 0x70
NRPN_GEQ_IN = 0x71

# Strictly boolean NRPNs (VA must be 0x00 or 0x01; catches 0x7F bug)
BOOLEAN_NRPN_IDS: Set[int] = {
    0x11, 0x14, 0x18, 0x46, 0x50, 0x51, 0x55, 0x57,
    0x59, 0x5A, 0x64, 0x68, 0x69, 0x6A, 0x6D, 0x71,
    0x12, 0x6B,  # USB source & Insert In/Out from V1.9+ spec
}

# NRPNs requiring VX == 0x00
VX_ZERO_ONLY_IDS: Set[int] = {
    0x11, 0x14, 0x46, 0x68, 0x6D, 0x71,  # *_IN
    0x57, 0x5D,  # PREAMP_SOURCE, DSNAKE_PATCH
    0x12, 0x5E,  # USB_SOURCE, GROUP_MODE
}

# Official 13-point fader/send taper (for realistic defaults and optional 0dB checks)
FADER_ZERO_DB_VA = 0x62

# Default realistic scribble names (<= 6 printable ASCII chars)
DEFAULT_NAMES: Dict[int, str] = {
    0x20: "Kick",
    0x21: "Snare",
    0x22: "Bass",
    0x23: "LeadVx",
    0x24: "GtrL",
    0x25: "Keys",
    0x26: "Hat",
    0x27: "Tom1",
    0x28: "Tom2",
    0x29: "OHL",
    0x2A: "OHR",
    0x2B: "BGV1",
    0x2C: "BGV2",
    0x2D: "GtrR",
    0x2E: "Synth",
    0x2F: "Perc",
    0x30: "Ch17",
    0x31: "Ch18",
    0x32: "Ch19",
    0x33: "Ch20",
    0x34: "Ch21",
    0x35: "Ch22",
    0x36: "Ch23",
    0x37: "Ch24",
    0x40: "ST1",
    0x41: "ST2",
    0x42: "ST3",
    0x08: "FX1Rt",
    0x09: "FX2Rt",
    0x0A: "FX3Rt",
    0x0B: "FX4Rt",
    0x10: "DCA1",
    0x11: "DCA2",
    0x12: "DCA3",
    0x13: "DCA4",
    0x60: "Wedge1",
    0x61: "Wedge2",
    0x62: "Wedge3",
    0x63: "Wedge4",
    0x64: "IEM56",
    0x65: "IEM78",
    0x66: "IEM910",
    0x67: "Main",
    0x68: "Grp12",
    0x69: "Grp34",
    0x6C: "Mtx12",
    0x6D: "Mtx34",
    0x00: "Hall",
    0x01: "Plate",
    0x02: "Delay",
    0x03: "Chorus",
}

# Qu-24 meter block counts per official Qu_MIDI_Protocol_V1.9.pdf Page 12:
#   24 Mono Input blocks x 10   = 240
#    3 Stereo Input blocks x 20 =  60
#  180 unused meters            = 180
#    4 Mono Mix blocks x 10     =  40
#    4 Stereo Mix blocks x 20   =  80  (Mix 5-6, 7-8, 9-10, LR)
#    2 Stereo Group blocks x 20 =  40
#    2 Stereo Matrix blocks x20 =  40
#    1 Stereo Monitor block     =  78  (13 + 3 unused + 31 RTA L + 31 RTA R)
#    4 Stereo FX blocks x 18    =  72  (9 + 9 unused)
# Total = 830 signed 7Q8 offset-0x8000 meters (1660 bytes raw -> 1898 bytes 7-bit-ized)
QU24_METER_MONO_OFFSET = 0
QU24_METER_STEREO_IN_OFFSET = 240
QU24_METER_UNUSED_OFFSET = 300
QU24_METER_MONO_MIX_OFFSET = 480
QU24_METER_STEREO_MIX_OFFSET = 520  # LR is index 3 -> offset 520 + 60 = 580
QU24_METER_LR_OFFSET = 580
QU24_METER_GRP_OFFSET = 600
QU24_METER_MTX_OFFSET = 640
QU24_METER_MON_OFFSET = 680
QU24_METER_FX_OFFSET = 758
QU24_METER_TOTAL_COUNT = 830


def db_to_meter_u16(db: float) -> int:
    """Encode dB as big-endian unsigned 16-bit signed 7Q8 offset-0x8000 value (spec p.11)."""
    raw = int(round(db * 256.0)) + 0x8000
    return max(0, min(0xFFFF, raw))


def pack_7bit_qu_meters(raw_bytes: bytes) -> bytes:
    """Pack raw 8-bit big-endian meter payload into Allen & Heath 7-bit-ized form (spec p.11).

    Every group of up to 7 bytes becomes (1 + len) MIDI data bytes where the header byte
    holds bit 6 = MSB of byte 0, bit 5 = MSB of byte 1, ..., bit 0 = MSB of byte 6.
    """
    out = bytearray()
    for i in range(0, len(raw_bytes), 7):
        chunk = raw_bytes[i : i + 7]
        hdr = 0
        body = bytearray()
        for k, b in enumerate(chunk):
            if b & 0x80:
                hdr |= 0x40 >> k
            body.append(b & 0x7F)
        out.append(hdr)
        out.extend(body)
    return bytes(out)


def unpack_7bit_qu_meters(packed: bytes) -> bytes:
    """Inverse helper for self-testing spec p.11 worked example."""
    out = bytearray()
    i = 0
    n = len(packed)
    while i < n:
        hdr = packed[i]
        i += 1
        for k in range(7):
            if i >= n:
                break
            b = packed[i] & 0x7F
            if hdr & (0x40 >> k):
                b |= 0x80
            out.append(b)
            i += 1
    return bytes(out)


def parse_fw_version(fw: str) -> Tuple[int, int]:
    parts = str(fw).strip().lstrip("vV").split(".")
    try:
        major = int(parts[0]) if parts and parts[0] else 1
    except ValueError:
        major = 1
    try:
        minor = int(parts[1]) if len(parts) > 1 and parts[1] else 9
    except ValueError:
        minor = 9
    return (max(0, min(127, major)), max(0, min(127, minor)))


def is_printable_ascii(data: bytes) -> bool:
    return all(0x20 <= b <= 0x7E for b in data)


@dataclass
class ReceivedNrpn:
    ts: float
    midi_ch: int
    ch: int
    param_id: int
    va: int
    vx: int


@dataclass
class ChannelRxState:
    nrpn_msb: int = -1
    nrpn_lsb: int = -1
    nrpn_data_msb: int = -1
    bank_msb: int = -1
    bank_lsb: int = -1


class _QuUdpDiscoveryProtocol(asyncio.DatagramProtocol):
    def __init__(self, emulator: "Qu24HardwareEmulator") -> None:
        self.emulator = emulator
        self.transport: Optional[asyncio.DatagramTransport] = None

    def connection_made(self, transport: asyncio.BaseTransport) -> None:
        self.transport = transport  # type: ignore[assignment]

    def datagram_received(self, data: bytes, addr: Tuple[str, int]) -> None:
        self.emulator.udp_requests_received += 1
        stripped = data.strip(b"\x00\r\n ")
        if stripped == b"Qu Find" or data == b"Qu Find":
            if self.transport is not None:
                self.transport.sendto(b"Qu-24", addr)
                LOGGER.debug("UDP Qu Find from %s -> replied Qu-24", addr)


class Qu24HardwareEmulator:
    """Spec-strict Allen & Heath Qu-24 V1.9+ TCP 51325 + UDP 51320 emulator."""

    def __init__(
        self,
        host: str = "127.0.0.1",
        port: int = 51325,
        udp_port: int = 51320,
        midi_ch_1based: int = 4,
        fw_version: str = "1.9",
        demo_moves: bool = False,
        active_sense_interval_s: float = 0.30,
        ipad_timeout_s: float = 5.0,
        active_sense_timeout_s: float = 12.0,
        meter_interval_s: float = 0.12,
        dump_chunk_range: Tuple[int, int] = (1, 5),
    ) -> None:
        if not (1 <= midi_ch_1based <= 16):
            raise ValueError(f"midi_ch_1based must be 1..16, got {midi_ch_1based}")
        self.host = host
        self.port = port
        self.udp_port = udp_port
        self.midi_ch_1based = midi_ch_1based
        self.midi_ch = midi_ch_1based - 1  # 0-indexed wire nibble (default 4 -> 0x03)
        self.fw_version = fw_version
        self.fw_major, self.fw_minor = parse_fw_version(fw_version)
        self.demo_moves = demo_moves
        self.active_sense_interval_s = active_sense_interval_s
        self.ipad_timeout_s = ipad_timeout_s
        self.active_sense_timeout_s = active_sense_timeout_s
        self.meter_interval_s = meter_interval_s
        self.dump_chunk_range = dump_chunk_range

        # Public test inspection attributes
        self.violations: List[str] = []
        self.rx_nrpns: List[ReceivedNrpn] = []
        self.rx_mutes: List[Tuple[float, int, int, bool]] = []
        self.rx_sysex: List[bytes] = []
        self.rx_scenes: List[Tuple[float, int, int]] = []
        self.contention_events: List[Dict[str, Any]] = []
        self.contention_count: int = 0
        self.shutdown_attempts: int = 0
        self.udp_requests_received: int = 0
        self.active_sense_rx_count: int = 0
        self.active_sense_tx_count: int = 0
        self.meter_frames_tx_count: int = 0
        self.state_dump_count: int = 0
        self.expect_zero_db_checks: List[Tuple[int, int, Optional[int]]] = []
        self.on_violation: Optional[Callable[[str], None]] = None

        # Internal Qu-24 state
        self.names: Dict[int, str] = {}
        self.faders: Dict[int, int] = {}
        self.mutes: Dict[int, bool] = {}
        self.pafl: Dict[int, bool] = {}
        self.lr_assign: Dict[int, bool] = {}
        self.pan: Dict[Tuple[int, int], int] = {}
        self.sends: Dict[Tuple[int, int], int] = {}
        self.mix_assign: Dict[Tuple[int, int], bool] = {}
        self.mix_pre_post: Dict[Tuple[int, int], bool] = {}
        self.preamp_source: Dict[int, int] = {}
        self.dsnake_patch: Dict[int, int] = {}
        self.local_gain: Dict[int, int] = {}
        self.local_48v: Dict[int, bool] = {}
        self.dsnake_gain: Dict[int, int] = {}  # keyed by socket index 0..39
        self.dsnake_pad: Dict[int, bool] = {}
        self.dsnake_48v: Dict[int, bool] = {}
        self.polarity: Dict[int, bool] = {}
        self.usb_trim: Dict[int, int] = {}
        self.st_trim: Dict[int, int] = {}
        self.hpf_in: Dict[int, bool] = {}
        self.hpf_freq: Dict[int, int] = {}
        self.peq_in: Dict[int, bool] = {}
        self.peq_params: Dict[Tuple[int, int], int] = {}
        self.gate_in: Dict[int, bool] = {}
        self.gate_params: Dict[Tuple[int, int], int] = {}
        self.comp_in: Dict[int, bool] = {}
        self.comp_params: Dict[Tuple[int, int], int] = {}
        self.delay_in: Dict[int, bool] = {}
        self.delay_time: Dict[int, int] = {}
        self.geq_in: Dict[int, bool] = {}
        self.geq_gains: Dict[Tuple[int, int], int] = {}
        self.current_scene: int = 0
        self.strip_meter_db: Dict[int, float] = {}
        self.strip_gr_db: Dict[int, float] = {}
        self.master_meter_l_db: float = -6.0
        self.master_meter_r_db: float = -5.5
        self._init_default_state()

        # Server/connection runtime state
        self._tcp_server: Optional[asyncio.AbstractServer] = None
        self._udp_transport: Optional[asyncio.DatagramTransport] = None
        self._active_reader: Optional[asyncio.StreamReader] = None
        self._active_writer: Optional[asyncio.StreamWriter] = None
        self._active_client_task: Optional[asyncio.Task[None]] = None
        self._idle_task: Optional[asyncio.Task[None]] = None
        self._meter_task: Optional[asyncio.Task[None]] = None
        self._demo_task: Optional[asyncio.Task[None]] = None
        self._tx_lock = asyncio.Lock()
        self._stream_lock = asyncio.Lock()
        self._meters_enabled = False
        self._ipad_mode = False
        self._dump_in_progress = False
        self._saw_client_active_sense = False
        self._last_client_rx_mono = 0.0
        self._last_tx_mono = 0.0
        self._running = False
        self._rx_parser_reset()
        self._rng = random.Random(2419)

    def _init_default_state(self) -> None:
        self.names = dict(DEFAULT_NAMES)

        for idx, ch in enumerate(MONO_INPUT_BYTES):
            # Realistic non-zero initial values across strips
            self.faders[ch] = 0x5A if idx < 4 else (0x4F if idx < 8 else 0x3F)
            self.mutes[ch] = idx == 4  # CH5 muted initially
            self.pafl[ch] = False
            self.lr_assign[ch] = True
            self.pan[(ch, 0x07)] = 0x25  # Center
            self.preamp_source[ch] = 0
            self.dsnake_patch[ch] = idx
            self.local_gain[ch] = 0x38 + (idx % 6) * 2
            self.local_48v[ch] = idx in (3, 9, 10)  # LeadVx + OHs
            self.polarity[ch] = idx == 1  # Snare phase flipped
            self.hpf_in[ch] = idx in (1, 3, 4, 5, 6, 9, 10)
            self.hpf_freq[ch] = 0x24 if idx == 3 else 0x1D
            self.peq_in[ch] = idx < 6
            self.peq_params[(ch, NRPN_PEQ_LF_GAIN)] = 0x46 if idx == 0 else 0x40
            self.peq_params[(ch, NRPN_PEQ_LF_FREQ)] = 0x1C
            self.peq_params[(ch, NRPN_PEQ_LF_WIDTH)] = 0x28
            self.peq_params[(ch, NRPN_PEQ_LF_TYPE)] = 0x06 if idx == 0 else 0x00
            self.peq_params[(ch, NRPN_PEQ_LM_GAIN)] = 0x38 if idx == 0 else 0x40
            self.peq_params[(ch, NRPN_PEQ_LM_FREQ)] = 0x46
            self.peq_params[(ch, NRPN_PEQ_LM_WIDTH)] = 0x44
            self.peq_params[(ch, NRPN_PEQ_HM_GAIN)] = 0x44 if idx == 3 else 0x40
            self.peq_params[(ch, NRPN_PEQ_HM_FREQ)] = 0x62
            self.peq_params[(ch, NRPN_PEQ_HM_WIDTH)] = 0x40
            self.peq_params[(ch, NRPN_PEQ_HF_GAIN)] = 0x48 if idx == 3 else 0x40
            self.peq_params[(ch, NRPN_PEQ_HF_FREQ)] = 0x6E
            self.peq_params[(ch, NRPN_PEQ_HF_WIDTH)] = 0x2A
            self.peq_params[(ch, NRPN_PEQ_HF_TYPE)] = 0x06
            self.gate_in[ch] = idx in (0, 1, 7, 8)
            self.gate_params[(ch, NRPN_GATE_ATTACK)] = 0x18
            self.gate_params[(ch, NRPN_GATE_RELEASE)] = 0x34
            self.gate_params[(ch, NRPN_GATE_HOLD)] = 0x26
            self.gate_params[(ch, NRPN_GATE_THRESH)] = 0x48
            self.gate_params[(ch, NRPN_GATE_DEPTH)] = 0x32
            self.comp_in[ch] = idx in (0, 1, 2, 3)
            self.comp_params[(ch, NRPN_COMP_TYPE)] = 0x01 if idx == 3 else 0x00
            self.comp_params[(ch, NRPN_COMP_ATTACK)] = 0x24
            self.comp_params[(ch, NRPN_COMP_RELEASE)] = 0x3A
            self.comp_params[(ch, NRPN_COMP_KNEE)] = 0x01 if idx == 3 else 0x00
            self.comp_params[(ch, NRPN_COMP_RATIO)] = 0x50  # 2.6:1 exact anchor
            self.comp_params[(ch, NRPN_COMP_THRESH)] = 0x56
            self.comp_params[(ch, NRPN_COMP_MAKEUP)] = 0x14
            self.delay_in[ch] = False
            self.delay_time[ch] = 0x00
            self.usb_trim[ch] = 0x40
            # Sends (M1=0x00, M5_6=0x04, GRP1=0x08, MTX1=0x0C, FX1=0x10)
            for vx in (0x00, 0x01, 0x04, 0x08, 0x10):
                self.sends[(ch, vx)] = 0x4F if (idx < 4 and vx in (0x00, 0x10)) else 0x00
                self.mix_assign[(ch, vx)] = vx != 0x08 or idx in (0, 1)
                self.mix_pre_post[(ch, vx)] = vx in (0x00, 0x01, 0x04)
            # Realistic meter defaults
            self.strip_meter_db[idx] = -12.0 + (idx * -2.5) if idx < 6 else -52.0
            self.strip_gr_db[idx] = -3.5 if idx in (0, 1, 3) else 0.0

        # Specific hero strip presets from specification
        self.faders[0x20] = 0x4F  # CH1 Kick = -5.0 dB
        self.faders[0x21] = 0x57  # CH2 Snare
        self.preamp_source[0x21] = 1  # CH2 = dSNAKE
        self.dsnake_patch[0x21] = 5  # socket 5
        self.faders[0x22] = 0x45  # CH3 Bass
        self.faders[0x23] = FADER_ZERO_DB_VA  # CH4 LeadVx = 0.0 dB
        self.pan[(0x24, 0x07)] = 0x10  # GtrL panned left
        self.pan[(0x25, 0x07)] = 0x3A  # Keys panned right

        for sock in range(40):
            self.dsnake_gain[sock] = 0x45 if sock == 5 else 0x2E
            self.dsnake_pad[sock] = False
            self.dsnake_48v[sock] = sock == 5

        for ch in STEREO_INPUT_BYTES + FX_RET_BYTES + DCA_BYTES:
            self.faders[ch] = 0x4F if ch in STEREO_INPUT_BYTES else 0x3F
            self.mutes[ch] = False
            self.pafl[ch] = False
            self.st_trim[ch] = 0x40
            self.pan[(ch, 0x07)] = 0x25

        for bus in ALL_BUS_BYTES:
            self.faders[bus] = FADER_ZERO_DB_VA if bus == MAIN_LR_BYTE else 0x4F
            self.mutes[bus] = False
            self.pafl[bus] = False
            self.delay_in[bus] = False
            self.delay_time[bus] = 0x00
            if bus in ALL_GEQ_BUS_BYTES:
                self.geq_in[bus] = bus in (MAIN_LR_BYTE, 0x60)
                for band in range(28):
                    self.geq_gains[(bus, band)] = 0x40
        self.geq_gains[(MAIN_LR_BYTE, 5)] = 0x35
        self.geq_gains[(MAIN_LR_BYTE, 12)] = 0x30
        self.geq_gains[(0x60, 18)] = 0x2B

    def _rx_parser_reset(self) -> None:
        self._running_status: int = 0
        self._expected_data_len: int = 0
        self._data_buf: bytearray = bytearray()
        self._in_sysex: bool = False
        self._sysex_buf: bytearray = bytearray()
        self._ch_state: Dict[int, ChannelRxState] = {i: ChannelRxState() for i in range(16)}

    def _record_violation(self, msg: str) -> None:
        LOGGER.warning("PROTOCOL VIOLATION: %s", msg)
        self.violations.append(msg)
        if self.on_violation is not None:
            self.on_violation(msg)

    def clear_violations(self) -> None:
        self.violations.clear()

    def clear_history(self) -> None:
        self.rx_nrpns.clear()
        self.rx_mutes.clear()
        self.rx_sysex.clear()
        self.rx_scenes.clear()
        self.expect_zero_db_checks.clear()

    def expect_zero_db(self, ch_byte: int, param_id: int = NRPN_FADER, vx: Optional[int] = 0x07) -> None:
        """Register an expectation that the next matching fader/send NRPN equals 0.0 dB (0x62)."""
        self.expect_zero_db_checks.append((ch_byte, param_id, vx))

    def get_last_nrpn(
        self, ch_byte: int, param_id: int, vx: Optional[int] = None
    ) -> Optional[ReceivedNrpn]:
        for item in reversed(self.rx_nrpns):
            if item.ch == ch_byte and item.param_id == param_id:
                if vx is None or item.vx == vx:
                    return item
        return None

    def sysex_header(self, ch: Optional[int] = None) -> bytes:
        n = self.midi_ch if ch is None else ch
        return AH_SYSEX_PREFIX + bytes([n & 0x7F])

    def build_identity_reply(self) -> bytes:
        """14-byte Qu-24 identity reply: F0 00 00 1A 50 11 01 00 <n> 11 02 <maj> <min> F7."""
        return self.sysex_header() + bytes([0x11, QU24_BOX_ID, self.fw_major, self.fw_minor, 0xF7])

    def build_end_sync_reply(self) -> bytes:
        """11-byte End Sync reply: F0 00 00 1A 50 11 01 00 <n> 14 F7."""
        return self.sysex_header() + bytes([0x14, 0xF7])

    def build_name_reply(self, ch_byte: int) -> bytes:
        name = self.names.get(ch_byte & 0x7F, "")
        ascii_bytes = name.encode("ascii", errors="replace")[:16]
        return self.sysex_header() + bytes([0x02, ch_byte & 0x7F]) + ascii_bytes + b"\xF7"

    def build_meter_frame(self) -> bytes:
        """Build spec-exact Page 11-12 Qu-24 0x13 Meter Data SysEx frame."""
        meters: List[float] = []

        # 24 Mono Input blocks x 10 meters each
        for idx in range(24):
            post_pre = self.strip_meter_db.get(idx, -52.0)
            gr = self.strip_gr_db.get(idx, 0.0)
            meters.extend([
                post_pre,       # 0: Post Preamp
                post_pre - 0.5, # 1: Post PEQ
                post_pre - 1.0, # 2: Post Compressor
                post_pre - 1.0, # 3: Post Delay
                post_pre - 2.0, # 4: Gate Side Chain
                post_pre - 1.5, # 5: Compressor Side Chain
                post_pre,       # 6: Direct Out
                0.0,            # 7: Gate Gain Reduction
                gr,             # 8: Compressor Gain Reduction
                0.0,            # 9: Ducker Gain Reduction
            ])
        assert len(meters) == QU24_METER_STEREO_IN_OFFSET

        # 3 Stereo Input blocks x 20 meters each
        for st_idx in range(3):
            lvl = -28.0 if st_idx == 0 else -60.0
            for _ in range(2):  # L, R
                meters.extend([lvl, lvl, lvl, lvl, lvl, lvl, lvl, 0.0, 0.0, 0.0])
        assert len(meters) == QU24_METER_UNUSED_OFFSET

        # 180 unused meters
        meters.extend([-120.0] * 180)
        assert len(meters) == QU24_METER_MONO_MIX_OFFSET

        # 4 Mono Mix blocks x 10 meters each (Mix 1..4)
        for mx in range(4):
            lvl = -14.0 - mx * 3.0
            meters.extend([
                -120.0, lvl, lvl, lvl, lvl, lvl, lvl, lvl, -1.0 if mx == 0 else 0.0, 0.0,
            ])
        assert len(meters) == QU24_METER_STEREO_MIX_OFFSET

        # 4 Stereo Mix blocks x 20 meters each: Mix 5-6, 7-8, 9-10, LR (index 3)
        for smx in range(4):
            if smx == 3:
                lvl_l, lvl_r = self.master_meter_l_db, self.master_meter_r_db
                gr_l, gr_r = -1.5, -1.5
            else:
                lvl_l, lvl_r = -22.0 - smx * 2.0, -22.5 - smx * 2.0
                gr_l, gr_r = 0.0, 0.0
            # L half (10 meters; Post Fader L = offset +5)
            meters.extend([-120.0, lvl_l, lvl_l, lvl_l, lvl_l, lvl_l, lvl_l, lvl_l, gr_l, 0.0])
            # R half (10 meters; Post Fader R = offset +15)
            meters.extend([-120.0, lvl_r, lvl_r, lvl_r, lvl_r, lvl_r, lvl_r, lvl_r, gr_r, 0.0])
        assert len(meters) == QU24_METER_GRP_OFFSET

        # 2 Stereo Group blocks x 20 meters each
        for _ in range(2):
            for _ in range(2):
                meters.extend([-120.0, -24.0, -24.0, -24.0, -24.0, -24.0, -24.0, -24.0, 0.0, 0.0])
        assert len(meters) == QU24_METER_MTX_OFFSET

        # 2 Stereo Matrix blocks x 20 meters each
        for _ in range(2):
            for _ in range(2):
                meters.extend([-120.0, -30.0, -30.0, -30.0, -30.0, -30.0, -30.0, -30.0, 0.0, 0.0])
        assert len(meters) == QU24_METER_MON_OFFSET

        # 1 Stereo Monitor block = 78 meters (13 + 3 unused + 31 RTA L + 31 RTA R)
        mon_l, mon_r = self.master_meter_l_db, self.master_meter_r_db
        meters.extend([
            mon_l, mon_r, (mon_l + mon_r) / 2.0,  # PAFL L, R, Mono
            -120.0, -120.0,                        # Talkback, SigGen
            mon_l, mon_r,                          # Main Pre Fader L, R
            mon_l, mon_r,                          # Main Post Fader L, R
            (mon_l + mon_r) / 2.0,                 # Main Mono Sum Pre
            (mon_l + mon_r) / 2.0,                 # Main Mono Sum Post
            mon_l, mon_r,                          # USB A Rec Out L, R
            -120.0, -120.0, -120.0,                # 3 unused
        ])
        meters.extend([-36.0] * 31)  # RTA L
        meters.extend([-36.0] * 31)  # RTA R
        assert len(meters) == QU24_METER_FX_OFFSET

        # 4 Stereo FX blocks x 18 meters each (9 active + 9 unused)
        for _ in range(4):
            meters.extend([-20.0, -20.0, -17.0, -20.0, -20.0, -120.0, -120.0, -18.0, -18.0])
            meters.extend([-120.0] * 9)
        assert len(meters) == QU24_METER_TOTAL_COUNT

        raw = bytearray(len(meters) * 2)
        for idx, db in enumerate(meters):
            struct.pack_into(">H", raw, idx * 2, db_to_meter_u16(db))
        packed = pack_7bit_qu_meters(bytes(raw))
        return self.sysex_header() + b"\x13" + packed + b"\xF7"

    # ------------------------------------------------------------------
    # Stream encoding helpers (Running Status + NRPN Parameter Latching)
    # ------------------------------------------------------------------
    def encode_nrpn_stream(
        self, items: Sequence[Tuple[int, int, int, int]], running_status: bool = True
    ) -> bytes:
        """Encode (ch, param_id, va, vx) tuples using Running Status + NRPN Parameter Latching."""
        status = 0xB0 | self.midi_ch
        out = bytearray()
        status_sent = False
        prev_ch = -1
        prev_id = -1

        def emit_cc(cc: int, val: int) -> None:
            nonlocal status_sent
            if not running_status or not status_sent:
                out.append(status)
                status_sent = True
            out.append(cc & 0x7F)
            out.append(val & 0x7F)

        for ch, param_id, va, vx in items:
            if ch != prev_ch:
                emit_cc(99, ch)
                emit_cc(98, param_id)
                prev_ch = ch
                prev_id = param_id
            elif param_id != prev_id:
                # Deliberately omit CC 99 (channel latched!)
                emit_cc(98, param_id)
                prev_id = param_id
            # Else deliberately omit both CC 99 and CC 98 (channel + param latched!)
            emit_cc(6, va)
            emit_cc(38, vx)
        return bytes(out)

    def build_state_dump_bytes(self) -> bytes:
        """Build a realistic Qu-24 state dump using Running Status + NRPN latching + mutes."""
        items: List[Tuple[int, int, int, int]] = []

        # Mono inputs (CH1..CH24) — full processing on hero strips CH1..CH6, compact on CH7..24
        for idx, ch in enumerate(MONO_INPUT_BYTES):
            items.append((ch, NRPN_FADER, self.faders[ch], 0x07))
            items.append((ch, NRPN_LR_ASSIGN, 1 if self.lr_assign[ch] else 0, 0x07))
            items.append((ch, NRPN_PAN, self.pan[(ch, 0x07)], 0x07))
            items.append((ch, NRPN_PREAMP_SOURCE, self.preamp_source[ch], 0x00))
            items.append((ch, NRPN_DSNAKE_PATCH, self.dsnake_patch[ch], 0x00))
            if self.preamp_source[ch] == 1:
                sock = self.dsnake_patch[ch]
                items.append((ch, NRPN_DSNAKE_GAIN, self.dsnake_gain[sock], sock))
                items.append((ch, NRPN_DSNAKE_PAD, 1 if self.dsnake_pad[sock] else 0, sock))
                items.append((ch, NRPN_DSNAKE_48V, 1 if self.dsnake_48v[sock] else 0, sock))
            else:
                items.append((ch, NRPN_PREAMP_GAIN, self.local_gain[ch], 0x07))
                items.append((ch, NRPN_PHANTOM_48V, 1 if self.local_48v[ch] else 0, 0x07))
            items.append((ch, NRPN_POLARITY, 1 if self.polarity[ch] else 0, 0x07))
            items.append((ch, NRPN_HPF_IN, 1 if self.hpf_in[ch] else 0, 0x00))
            items.append((ch, NRPN_HPF_FREQ, self.hpf_freq[ch], 0x07))
            items.append((ch, NRPN_PEQ_IN, 1 if self.peq_in[ch] else 0, 0x00))
            if idx < 6:
                for pid in (
                    NRPN_PEQ_LF_GAIN, NRPN_PEQ_LF_FREQ, NRPN_PEQ_LF_WIDTH, NRPN_PEQ_LF_TYPE,
                    NRPN_PEQ_LM_GAIN, NRPN_PEQ_LM_FREQ, NRPN_PEQ_LM_WIDTH,
                    NRPN_PEQ_HM_GAIN, NRPN_PEQ_HM_FREQ, NRPN_PEQ_HM_WIDTH,
                    NRPN_PEQ_HF_GAIN, NRPN_PEQ_HF_FREQ, NRPN_PEQ_HF_WIDTH, NRPN_PEQ_HF_TYPE,
                ):
                    items.append((ch, pid, self.peq_params[(ch, pid)], 0x07))
                items.append((ch, NRPN_GATE_IN, 1 if self.gate_in[ch] else 0, 0x00))
                for pid in (
                    NRPN_GATE_ATTACK, NRPN_GATE_RELEASE, NRPN_GATE_HOLD,
                    NRPN_GATE_THRESH, NRPN_GATE_DEPTH,
                ):
                    items.append((ch, pid, self.gate_params[(ch, pid)], 0x07))
                items.append((ch, NRPN_COMP_IN, 1 if self.comp_in[ch] else 0, 0x00))
                for pid in (
                    NRPN_COMP_TYPE, NRPN_COMP_ATTACK, NRPN_COMP_RELEASE,
                    NRPN_COMP_KNEE, NRPN_COMP_RATIO, NRPN_COMP_THRESH, NRPN_COMP_MAKEUP,
                ):
                    items.append((ch, pid, self.comp_params[(ch, pid)], 0x07))
            # Repeat SEND_LEVEL consecutively to exercise full CC99+CC98 latching
            for vx in (0x00, 0x01, 0x04, 0x08, 0x10):
                items.append((ch, NRPN_SEND_LEVEL, self.sends[(ch, vx)], vx))
            for vx in (0x00, 0x04, 0x08, 0x10):
                items.append((ch, NRPN_MIX_ASSIGN, 1 if self.mix_assign.get((ch, vx), False) else 0, vx))

        # Bus masters + GEQ
        for bus in ALL_BUS_BYTES:
            items.append((bus, NRPN_FADER, self.faders[bus], 0x07))
            if bus in ALL_GEQ_BUS_BYTES:
                items.append((bus, NRPN_GEQ_IN, 1 if self.geq_in.get(bus, False) else 0, 0x00))
                if bus in (MAIN_LR_BYTE, 0x60):
                    for band in range(28):
                        items.append((bus, NRPN_GEQ_GAIN, self.geq_gains[(bus, band)], band))

        # ST / FX Ret / DCA faders
        for ch in STEREO_INPUT_BYTES + FX_RET_BYTES + DCA_BYTES:
            items.append((ch, NRPN_FADER, self.faders[ch], 0x07))

        stream = bytearray(self.encode_nrpn_stream(items, running_status=True))

        # Append Mute states using Running Status Note On + trailing vel=0x00
        note_status = 0x90 | self.midi_ch
        stream.append(note_status)
        for ch in MONO_INPUT_BYTES + (MAIN_LR_BYTE, 0x60):
            vel = 0x7F if self.mutes.get(ch, False) else 0x3F
            stream.extend((ch, vel, ch, 0x00))
        return bytes(stream)

    # ------------------------------------------------------------------
    # Lifecycle & Networking
    # ------------------------------------------------------------------
    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        loop = asyncio.get_running_loop()

        if self.udp_port is not None and self.udp_port >= 0 and self.udp_port != 0:
            udp_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            udp_sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                udp_sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            except OSError:
                pass
            udp_sock.setblocking(False)
            udp_sock.bind((self.host, self.udp_port))
            self._udp_transport, _ = await loop.create_datagram_endpoint(
                lambda: _QuUdpDiscoveryProtocol(self), sock=udp_sock
            )
            self.udp_port = udp_sock.getsockname()[1]

        self._tcp_server = await asyncio.start_server(
            self._handle_tcp_accept, self.host, self.port, reuse_address=True
        )
        sockets = self._tcp_server.sockets or []
        if sockets:
            self.port = sockets[0].getsockname()[1]

        if self.demo_moves:
            self._demo_task = asyncio.create_task(self._demo_loop())

        LOGGER.info(
            "Qu-24 Emulator ready on TCP %s:%d, UDP %s, MIDI Ch %d (0x%02X), FW %s",
            self.host,
            self.port,
            self.udp_port if self.udp_port else "disabled",
            self.midi_ch_1based,
            self.midi_ch,
            self.fw_version,
        )

    async def stop(self) -> None:
        self._running = False
        if self._demo_task is not None:
            self._demo_task.cancel()
            try:
                await self._demo_task
            except asyncio.CancelledError:
                pass
            self._demo_task = None
        await self.drop_client()
        if self._tcp_server is not None:
            self._tcp_server.close()
            try:
                await self._tcp_server.wait_closed()
            except Exception:
                pass
            self._tcp_server = None
        if self._udp_transport is not None:
            self._udp_transport.close()
            self._udp_transport = None

    @property
    def has_client(self) -> bool:
        return self._active_writer is not None and not self._active_writer.is_closing()

    async def wait_for_client(self, timeout: float = 5.0) -> bool:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.has_client:
                return True
            await asyncio.sleep(0.02)
        return False

    async def drop_client(self) -> None:
        writer = self._active_writer
        task = self._active_client_task
        self._active_writer = None
        self._active_reader = None
        self._meters_enabled = False
        self._ipad_mode = False
        self._saw_client_active_sense = False
        if self._idle_task is not None:
            self._idle_task.cancel()
            self._idle_task = None
        if self._meter_task is not None:
            self._meter_task.cancel()
            self._meter_task = None
        if writer is not None:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
        if task is not None and task is not asyncio.current_task():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        self._active_client_task = None

    async def _handle_tcp_accept(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter
    ) -> None:
        peer = writer.get_extra_info("peername")
        # Single-client TCP 51325 enforcement per official Qu V1.9+ spec p.1 & p.10
        if self._active_writer is not None and not self._active_writer.is_closing():
            self.contention_count += 1
            event = {"ts": time.time(), "peer": str(peer), "reason": "single_client_tcp_51325"}
            self.contention_events.append(event)
            LOGGER.warning("TCP 51325 contention: rejecting second client %s", peer)
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
            return

        sock = writer.get_extra_info("socket")
        if sock is not None:
            try:
                sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            except OSError:
                pass

        LOGGER.info("TCP 51325 client connected from %s", peer)
        self._active_reader = reader
        self._active_writer = writer
        self._meters_enabled = False
        self._ipad_mode = False
        self._saw_client_active_sense = False
        self._rx_parser_reset()
        now = time.monotonic()
        self._last_client_rx_mono = now
        self._last_tx_mono = 0.0

        self._active_client_task = asyncio.current_task()
        self._idle_task = asyncio.create_task(self._idle_active_sense_loop(writer))

        try:
            # Spec p.3/10: emit immediate 0xFE Active Sense upon TCP connect
            await self._send_bytes_locked(writer, b"\xFE")
            self.active_sense_tx_count += 1

            while self._running and self._active_writer is writer:
                data = await reader.read(4096)
                if not data:
                    break
                self._last_client_rx_mono = time.monotonic()
                await self._ingest_bytes(data, writer)
        except asyncio.CancelledError:
            pass
        except (ConnectionResetError, BrokenPipeError, OSError) as exc:
            LOGGER.debug("TCP client %s disconnected: %s", peer, exc)
        finally:
            if self._active_writer is writer:
                self._active_writer = None
                self._active_reader = None
                self._active_client_task = None
                self._meters_enabled = False
                self._ipad_mode = False
                self._saw_client_active_sense = False
                if self._idle_task is not None:
                    self._idle_task.cancel()
                    self._idle_task = None
                if self._meter_task is not None:
                    self._meter_task.cancel()
                    self._meter_task = None
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
            LOGGER.info("TCP 51325 client disconnected: %s", peer)

    async def _send_bytes_locked(self, writer: asyncio.StreamWriter, data: bytes) -> None:
        if not data or writer.is_closing() or self._active_writer is not writer:
            return
        async with self._tx_lock:
            if writer.is_closing() or self._active_writer is not writer:
                return
            writer.write(data)
            await writer.drain()
            self._last_tx_mono = time.monotonic()

    async def _send_sysex_atomic(self, writer: asyncio.StreamWriter, data: bytes) -> None:
        if not data or writer.is_closing() or self._active_writer is not writer:
            return
        async with self._stream_lock:
            await self._send_bytes_locked(writer, data)

    async def _send_fragmented(
        self,
        data: bytes,
        chunk_range: Tuple[int, int] = (1, 5),
        interleave_fe: bool = True,
        delay_s: float = 0.0004,
        writer: Optional[asyncio.StreamWriter] = None,
    ) -> None:
        target = writer or self._active_writer
        if target is None or target.is_closing():
            return
        lo, hi = max(1, chunk_range[0]), max(1, chunk_range[1])
        if hi < lo:
            hi = lo
        async with self._stream_lock:
            pos = 0
            chunk_idx = 0
            n = len(data)
            while pos < n:
                if target.is_closing() or self._active_writer is not target:
                    return
                size = self._rng.randint(lo, hi)
                piece = data[pos : pos + size]
                pos += size
                if interleave_fe and chunk_idx > 0 and (chunk_idx % 3 == 0):
                    # Interleave 0xFE directly between fragments (legal real-time byte mid-message)
                    await self._send_bytes_locked(target, b"\xFE" + piece)
                    self.active_sense_tx_count += 1
                else:
                    await self._send_bytes_locked(target, piece)
                chunk_idx += 1
                if delay_s > 0:
                    await asyncio.sleep(delay_s)
                elif chunk_idx % 16 == 0:
                    await asyncio.sleep(0)

    async def _idle_active_sense_loop(self, writer: asyncio.StreamWriter) -> None:
        try:
            while self._running and self._active_writer is writer and not writer.is_closing():
                await asyncio.sleep(0.10)
                if self._active_writer is not writer or writer.is_closing():
                    break
                now = time.monotonic()
                idle_rx = now - self._last_client_rx_mono
                if not self._dump_in_progress:
                    if self._ipad_mode and idle_rx > self.ipad_timeout_s:
                        LOGGER.warning(
                            "iPadFlag=1 Active Sense timeout (%.2fs > %.2fs) — closing TCP 51325",
                            idle_rx,
                            self.ipad_timeout_s,
                        )
                        writer.close()
                        break
                    if (not self._ipad_mode) and self._saw_client_active_sense and idle_rx > self.active_sense_timeout_s:
                        LOGGER.warning(
                            "Active Sense timeout (%.2fs > %.2fs) — closing TCP 51325",
                            idle_rx,
                            self.active_sense_timeout_s,
                        )
                        writer.close()
                        break
                if (now - self._last_tx_mono) >= self.active_sense_interval_s:
                    await self._send_bytes_locked(writer, b"\xFE")
                    self.active_sense_tx_count += 1
        except asyncio.CancelledError:
            pass
        except (ConnectionResetError, BrokenPipeError, OSError):
            pass

    async def _meter_loop(self, writer: asyncio.StreamWriter) -> None:
        try:
            while (
                self._running
                and self._meters_enabled
                and self._active_writer is writer
                and not writer.is_closing()
            ):
                frame = self.build_meter_frame()
                await self._send_sysex_atomic(writer, frame)
                self.meter_frames_tx_count += 1
                await asyncio.sleep(self.meter_interval_s)
        except asyncio.CancelledError:
            pass
        except (ConnectionResetError, BrokenPipeError, OSError):
            pass

    async def _demo_loop(self) -> None:
        step = 0
        try:
            while self._running:
                await asyncio.sleep(1.0)
                if self.has_client:
                    va = 0x3F + (step % 4) * 0x0B
                    await self.emit_latched_fader_sweep(0x20, [va, min(0x7F, va + 4)])
                    step += 1
        except asyncio.CancelledError:
            pass

    # ------------------------------------------------------------------
    # Incoming MIDI + SysEx Parser & Strict V1.9+ TX Validator
    # ------------------------------------------------------------------
    async def _ingest_bytes(self, data: bytes, writer: asyncio.StreamWriter) -> None:
        for b in data:
            # System Real-Time bytes (0xF8..0xFF) can appear anywhere without affecting state
            if b >= 0xF8:
                if b == 0xFE:
                    self._saw_client_active_sense = True
                    self.active_sense_rx_count += 1
                continue

            if self._in_sysex:
                if b == 0xF7:
                    self._sysex_buf.append(0xF7)
                    frame = bytes(self._sysex_buf)
                    self._sysex_buf.clear()
                    self._in_sysex = False
                    await self._handle_sysex(frame, writer)
                elif b & 0x80:
                    # Non-realtime status aborts SysEx per MIDI 1.0 spec
                    self._sysex_buf.clear()
                    self._in_sysex = False
                    if b == 0xF0:
                        self._in_sysex = True
                        self._sysex_buf.append(0xF0)
                    else:
                        self._start_status(b)
                else:
                    self._sysex_buf.append(b)
                continue

            if b == 0xF0:
                self._in_sysex = True
                self._sysex_buf = bytearray([0xF0])
                continue

            if b & 0x80:
                self._start_status(b)
                continue

            # Data byte
            if self._expected_data_len == 0:
                continue
            self._data_buf.append(b)
            if len(self._data_buf) >= self._expected_data_len:
                msg = bytes(self._data_buf)
                self._data_buf.clear()
                self._handle_channel_message(self._running_status, msg)

    def _start_status(self, status: int) -> None:
        if status >= 0xF0:
            self._running_status = 0
            if status in (0xF1, 0xF3):
                self._expected_data_len = 1
            elif status == 0xF2:
                self._expected_data_len = 2
            else:
                self._expected_data_len = 0
            self._data_buf.clear()
            return
        self._running_status = status
        msg_type = status & 0xF0
        if msg_type in (0xC0, 0xD0):
            self._expected_data_len = 1
        else:
            self._expected_data_len = 2
        self._data_buf.clear()

    def _handle_channel_message(self, status: int, data: bytes) -> None:
        msg_type = status & 0xF0
        ch = status & 0x0F

        if ch != self.midi_ch:
            self._record_violation(
                f"Wrong MIDI channel: got ch={ch + 1} (0x{ch:02X}), expected ch={self.midi_ch_1based} (0x{self.midi_ch:02X}) "
                f"on msg 0x{status:02X} {data.hex()}"
            )
            return

        if msg_type == 0x80:
            # Note Off is explicitly ignored by Qu V1.9+ spec p.5
            return

        if msg_type == 0x90:
            note, vel = data[0], data[1]
            if vel == 0:
                # Trailing vel==00 Note Off is ignored per Qu V1.9+ spec p.5
                return
            mute = vel >= 0x40
            self.mutes[note] = mute
            self.rx_mutes.append((time.time(), ch, note, mute))
            return

        if msg_type == 0xB0:
            cc, val = data[0], data[1]
            cs = self._ch_state[ch]
            if cc == 0x00:
                cs.bank_msb = val
            elif cc == 0x20:
                cs.bank_lsb = val
            elif cc == 99:  # 0x63 NRPN MSB = CH
                cs.nrpn_msb = val
                cs.nrpn_data_msb = -1
            elif cc == 98:  # 0x62 NRPN LSB = ID (keep nrpn_msb latched)
                cs.nrpn_lsb = val
                cs.nrpn_data_msb = -1
            elif cc == 6:  # 0x06 Data Entry MSB = VA
                cs.nrpn_data_msb = val
            elif cc == 38:  # 0x26 Data Entry LSB = VX (keep msb/lsb latched!)
                if cs.nrpn_msb == 127 and cs.nrpn_lsb == 127:
                    cs.nrpn_msb = -1
                    cs.nrpn_lsb = -1
                    cs.nrpn_data_msb = -1
                    return
                if cs.nrpn_msb >= 0 and cs.nrpn_lsb >= 0 and cs.nrpn_data_msb >= 0:
                    self._validate_and_apply_nrpn(ch, cs.nrpn_msb, cs.nrpn_lsb, cs.nrpn_data_msb, val)
                    cs.nrpn_data_msb = -1
            elif cc in (100, 101) and val == 127:
                cs.nrpn_msb = -1
                cs.nrpn_lsb = -1
                cs.nrpn_data_msb = -1
            return

        if msg_type == 0xC0:
            program = data[0]
            cs = self._ch_state[ch]
            if cs.bank_msb == 0 and cs.bank_lsb == 0:
                if program > 0x63:
                    self._record_violation(f"Scene Recall out of range: SS=0x{program:02X} (> 0x63)")
                    return
                self.current_scene = program
                self.rx_scenes.append((time.time(), ch, program))
            return

    def _validate_and_apply_nrpn(self, midi_ch: int, ch: int, pid: int, va: int, vx: int) -> None:
        # 1. CRITICAL: Remote Shutdown 0x5F forbidden!
        if pid == NRPN_REMOTE_SHUTDOWN:
            self.shutdown_attempts += 1
            self._record_violation(
                f"CRITICAL: Remote Shutdown NRPN 0x5F received (CH=0x{ch:02X}, VA=0x{va:02X}, VX=0x{vx:02X}) — REJECTED"
            )
            return

        # 2. Invalid PEQ LM/HM Type NRPN IDs (0x08, 0x0C)
        if pid in (NRPN_PEQ_LM_TYPE_INVALID, NRPN_PEQ_HM_TYPE_INVALID):
            self._record_violation(
                f"Invalid PEQ LM/HM Type NRPN ID 0x{pid:02X} (CH=0x{ch:02X}, VA=0x{va:02X}, VX=0x{vx:02X}) — "
                "only LF (0x04) and HF (0x10) exist on Qu-24"
            )
            return

        # 3. Boolean NRPNs must use VA in (0x00, 0x01) — never 0x7F
        if pid in BOOLEAN_NRPN_IDS and va not in (0, 1):
            self._record_violation(
                f"Boolean NRPN 0x{pid:02X} has invalid VA=0x{va:02X} (expected 0x00 or 0x01) on CH=0x{ch:02X}"
            )
            return

        # 4. *_IN and 0x57 / 0x5D require VX == 0x00
        if pid in VX_ZERO_ONLY_IDS and vx != 0x00:
            self._record_violation(
                f"NRPN 0x{pid:02X} requires VX=0x00, got VX=0x{vx:02X} on CH=0x{ch:02X}"
            )
            return

        # 5. Pan (0x16) VA <= 0x4A and valid stereo bus VX
        if pid == NRPN_PAN:
            if va > 0x4A:
                self._record_violation(
                    f"Pan (0x16) VA=0x{va:02X} exceeds max 0x4A (Full Right) on CH=0x{ch:02X}"
                )
                return
            if vx not in VALID_PAN_VX:
                self._record_violation(
                    f"Pan (0x16) has invalid VX=0x{vx:02X} on CH=0x{ch:02X}"
                )
                return

        # 6. SEND_LEVEL (0x20), MIX_PRE_POST (0x50), MIX_ASSIGN (0x55) VX validation
        if pid in (NRPN_SEND_LEVEL, NRPN_MIX_PRE_POST):
            if vx not in VALID_SEND_VX:
                self._record_violation(
                    f"NRPN 0x{pid:02X} has invalid destination VX=0x{vx:02X} on CH=0x{ch:02X} "
                    "(must use 0x00..0x06, 0x08..0x0B, 0x0C..0x0D, 0x10..0x13 — NOT bus byte 0x60!)"
                )
                return
        elif pid == NRPN_MIX_ASSIGN:
            if vx not in VALID_MIX_ASSIGN_VX:
                self._record_violation(
                    f"MIX_ASSIGN (0x55) has invalid destination VX=0x{vx:02X} on CH=0x{ch:02X}"
                )
                return

        # 7. PEQ LF/HF Type (0x04, 0x10) must be Bell=0x00 or Shelf=0x06
        if pid in (NRPN_PEQ_LF_TYPE, NRPN_PEQ_HF_TYPE) and va not in (0x00, 0x06):
            self._record_violation(
                f"PEQ Type NRPN 0x{pid:02X} has invalid VA=0x{va:02X} (expected 0x00 Bell or 0x06 Shelf)"
            )
            return

        # 8. GEQ_GAIN (0x70) VX <= 0x1B (28 bands)
        if pid == NRPN_GEQ_GAIN:
            if vx > 0x1B:
                self._record_violation(
                    f"GEQ_GAIN (0x70) band VX=0x{vx:02X} out of range (> 0x1B) on CH=0x{ch:02X}"
                )
                return
            if ch not in ALL_GEQ_BUS_BYTES:
                self._record_violation(
                    f"GEQ_GAIN (0x70) targeted non-bus CH=0x{ch:02X}"
                )
                return

        # 9. dSNAKE preamp socket index <= 0x27 (40 sockets)
        if pid in (NRPN_DSNAKE_GAIN, NRPN_DSNAKE_PAD, NRPN_DSNAKE_48V) and vx > 0x27:
            self._record_violation(
                f"dSNAKE NRPN 0x{pid:02X} socket VX=0x{vx:02X} out of range (> 0x27)"
            )
            return
        if pid == NRPN_DSNAKE_PATCH and va > 0x27:
            self._record_violation(
                f"DSNAKE_PATCH (0x5D) socket VA=0x{va:02X} out of range (> 0x27)"
            )
            return

        # 10. COMP_TYPE (0x61) must be 0..3
        if pid == NRPN_COMP_TYPE and va not in (0, 1, 2, 3):
            self._record_violation(
                f"COMP_TYPE (0x61) invalid VA=0x{va:02X} (expected 0..3)"
            )
            return

        # 11. Optional 0.0 dB anchor expectation check (0 dB must be VA == 0x62)
        if pid in (NRPN_FADER, NRPN_SEND_LEVEL) and self.expect_zero_db_checks:
            for i, (exp_ch, exp_pid, exp_vx) in enumerate(self.expect_zero_db_checks):
                if exp_ch == ch and exp_pid == pid and (exp_vx is None or exp_vx == vx):
                    self.expect_zero_db_checks.pop(i)
                    if va != FADER_ZERO_DB_VA:
                        self._record_violation(
                            f"0.0 dB expectation failed on NRPN 0x{pid:02X} CH=0x{ch:02X} VX=0x{vx:02X}: "
                            f"got VA=0x{va:02X}, expected 0x62"
                        )
                        return
                    break

        # Store valid parameter into internal Qu-24 state
        self.rx_nrpns.append(ReceivedNrpn(time.time(), midi_ch, ch, pid, va, vx))
        self._apply_nrpn_to_state(ch, pid, va, vx)

    def _apply_nrpn_to_state(self, ch: int, pid: int, va: int, vx: int) -> None:
        if pid == NRPN_FADER:
            self.faders[ch] = va
        elif pid == NRPN_PAN:
            self.pan[(ch, vx)] = va
        elif pid == NRPN_LR_ASSIGN:
            self.lr_assign[ch] = va >= 1
        elif pid == NRPN_PAFL:
            self.pafl[ch] = va >= 1
        elif pid == NRPN_SEND_LEVEL:
            self.sends[(ch, vx)] = va
        elif pid == NRPN_MIX_ASSIGN:
            self.mix_assign[(ch, vx)] = va >= 1
        elif pid == NRPN_MIX_PRE_POST:
            self.mix_pre_post[(ch, vx)] = va >= 1
        elif pid == NRPN_PREAMP_SOURCE:
            self.preamp_source[ch] = va
        elif pid == NRPN_DSNAKE_PATCH:
            self.dsnake_patch[ch] = va
        elif pid == NRPN_PREAMP_GAIN:
            self.local_gain[ch] = va
        elif pid == NRPN_PHANTOM_48V:
            self.local_48v[ch] = va >= 1
        elif pid == NRPN_DSNAKE_GAIN:
            self.dsnake_gain[vx] = va
        elif pid == NRPN_DSNAKE_PAD:
            self.dsnake_pad[vx] = va >= 1
        elif pid == NRPN_DSNAKE_48V:
            self.dsnake_48v[vx] = va >= 1
        elif pid == NRPN_POLARITY:
            self.polarity[ch] = va >= 1
        elif pid == NRPN_USB_TRIM:
            self.usb_trim[ch] = va
        elif pid == NRPN_ST_TRIM:
            self.st_trim[ch] = va
        elif pid == NRPN_HPF_IN:
            self.hpf_in[ch] = va >= 1
        elif pid == NRPN_HPF_FREQ:
            self.hpf_freq[ch] = va
        elif pid == NRPN_PEQ_IN:
            self.peq_in[ch] = va >= 1
        elif 0x01 <= pid <= 0x10:
            self.peq_params[(ch, pid)] = va
        elif pid == NRPN_GATE_IN:
            self.gate_in[ch] = va >= 1
        elif 0x41 <= pid <= 0x45:
            self.gate_params[(ch, pid)] = va
        elif pid == NRPN_COMP_IN:
            self.comp_in[ch] = va >= 1
        elif 0x61 <= pid <= 0x67:
            self.comp_params[(ch, pid)] = va
        elif pid == NRPN_DELAY_IN:
            self.delay_in[ch] = va >= 1
        elif pid == NRPN_DELAY_TIME:
            self.delay_time[ch] = va
        elif pid == NRPN_GEQ_IN:
            self.geq_in[ch] = va >= 1
        elif pid == NRPN_GEQ_GAIN:
            self.geq_gains[(ch, vx)] = va

    async def _handle_sysex(self, frame: bytes, writer: asyncio.StreamWriter) -> None:
        self.rx_sysex.append(frame)
        if len(frame) < 11 or not frame.startswith(AH_SYSEX_PREFIX) or frame[-1] != 0xF7:
            # Ignore Universal MMC etc., flag malformed A&H Qu SysEx
            if frame.startswith(b"\xF0\x00\x00\x1A\x50\x11"):
                self._record_violation(f"Malformed Qu SysEx frame: {frame.hex(' ')}")
            return

        target_ch = frame[8]
        cmd = frame[9]

        if cmd == 0x10:
            # Get System State: accepts All-Call 0x7F or matching midi_ch
            if target_ch not in (0x7F, self.midi_ch):
                self._record_violation(
                    f"SysEx 0x10 wrong target channel 0x{target_ch:02X} "
                    f"(expected All-Call 0x7F or 0x{self.midi_ch:02X})"
                )
                return
            ipad_flag = frame[10] if len(frame) >= 12 else 0
            self._ipad_mode = bool(ipad_flag & 0x01)
            self.state_dump_count += 1
            LOGGER.info(
                "SysEx 0x10 System State Request (target=0x%02X, iPadFlag=%d) -> replying Qu-24 V%s on ch 0x%02X",
                target_ch,
                ipad_flag,
                self.fw_version,
                self.midi_ch,
            )
            await self._send_sysex_atomic(writer, self.build_identity_reply())
            await asyncio.sleep(0.01)
            self._dump_in_progress = True
            try:
                dump = self.build_state_dump_bytes()
                await self._send_fragmented(
                    dump,
                    chunk_range=self.dump_chunk_range,
                    interleave_fe=True,
                    delay_s=0.0,
                    writer=writer,
                )
                await self._send_sysex_atomic(writer, self.build_end_sync_reply())
            finally:
                self._dump_in_progress = False
                self._last_client_rx_mono = time.monotonic()
            return

        if target_ch != self.midi_ch:
            self._record_violation(
                f"SysEx cmd 0x{cmd:02X} wrong MIDI channel: got 0x{target_ch:02X}, expected 0x{self.midi_ch:02X}"
            )
            return

        if cmd == 0x01:
            if len(frame) < 12:
                self._record_violation(f"SysEx 0x01 Get Name too short: {frame.hex(' ')}")
                return
            ch_byte = frame[10]
            await self._send_sysex_atomic(writer, self.build_name_reply(ch_byte))
            return

        if cmd == 0x03:
            if len(frame) < 12:
                self._record_violation(f"SysEx 0x03 Set Name too short: {frame.hex(' ')}")
                return
            ch_byte = frame[10]
            name_bytes = frame[11:-1]
            if len(name_bytes) > 16:
                self._record_violation(
                    f"SysEx 0x03 Set Name length {len(name_bytes)} > 16 on CH=0x{ch_byte:02X}"
                )
                return
            if not is_printable_ascii(name_bytes):
                self._record_violation(
                    f"SysEx 0x03 Set Name contains non-printable ASCII on CH=0x{ch_byte:02X}: {name_bytes.hex(' ')}"
                )
                return
            self.names[ch_byte] = name_bytes.decode("ascii")
            return

        if cmd == 0x12:
            if len(frame) < 12:
                self._record_violation(f"SysEx 0x12 Meters Toggle too short: {frame.hex(' ')}")
                return
            on_off = frame[10]
            self._meters_enabled = on_off != 0
            if self._meters_enabled:
                if self._meter_task is None or self._meter_task.done():
                    # Emit one meter frame immediately, then stream periodically
                    await self._send_sysex_atomic(writer, self.build_meter_frame())
                    self.meter_frames_tx_count += 1
                    self._meter_task = asyncio.create_task(self._meter_loop(writer))
            else:
                if self._meter_task is not None:
                    self._meter_task.cancel()
                    self._meter_task = None
            return

    # ------------------------------------------------------------------
    # Hardware-Move Simulation Helpers (Mixer -> App RX)
    # ------------------------------------------------------------------
    async def emit_raw(
        self,
        data: bytes,
        chunk_range: Tuple[int, int] = (1, 5),
        interleave_fe: bool = True,
        delay_s: float = 0.0004,
    ) -> None:
        await self._send_fragmented(
            data, chunk_range=chunk_range, interleave_fe=interleave_fe, delay_s=delay_s
        )

    async def emit_latched_fader_sweep(
        self,
        ch_byte: int,
        va_values: Sequence[int],
        chunk_range: Tuple[int, int] = (1, 5),
        interleave_fe: bool = True,
        delay_s: float = 0.0003,
    ) -> None:
        if not va_values:
            return
        items = [(ch_byte, NRPN_FADER, va & 0x7F, 0x07) for va in va_values]
        self.faders[ch_byte] = va_values[-1] & 0x7F
        payload = self.encode_nrpn_stream(items, running_status=True)
        await self._send_fragmented(
            payload, chunk_range=chunk_range, interleave_fe=interleave_fe, delay_s=delay_s
        )

    async def emit_mute_toggle(
        self,
        ch_byte: int,
        mute: bool,
        trailing: str = "9n00",
        chunk_range: Tuple[int, int] = (1, 3),
        interleave_fe: bool = False,
    ) -> None:
        """Emit physical mute Note On with optional trailing 9N CH 00 and/or 8N CH 00."""
        self.mutes[ch_byte] = bool(mute)
        vel = 0x7F if mute else 0x3F
        buf = bytearray([0x90 | self.midi_ch, ch_byte & 0x7F, vel])
        if trailing in ("9n00", "both"):
            buf.extend([0x90 | self.midi_ch, ch_byte & 0x7F, 0x00])
        if trailing in ("8n00", "both"):
            buf.extend([0x80 | self.midi_ch, ch_byte & 0x7F, 0x00])
        await self._send_fragmented(
            bytes(buf), chunk_range=chunk_range, interleave_fe=interleave_fe, delay_s=0.0002
        )

    async def emit_nrpn(
        self,
        ch_byte: int,
        param_id: int,
        va: int,
        vx: int = 0x07,
        omit_ch: bool = False,
        omit_param: bool = False,
        running_status: bool = True,
        chunk_range: Tuple[int, int] = (1, 5),
        interleave_fe: bool = True,
    ) -> None:
        status = 0xB0 | self.midi_ch
        out = bytearray()
        first = True

        def add_cc(cc: int, val: int) -> None:
            nonlocal first
            if first or not running_status:
                out.append(status)
                first = False
            out.append(cc & 0x7F)
            out.append(val & 0x7F)

        if not omit_ch and not omit_param:
            add_cc(99, ch_byte)
        if not omit_param:
            add_cc(98, param_id)
        add_cc(6, va)
        add_cc(38, vx)
        self._apply_nrpn_to_state(ch_byte & 0x7F, param_id & 0x7F, va & 0x7F, vx & 0x7F)
        await self._send_fragmented(
            bytes(out), chunk_range=chunk_range, interleave_fe=interleave_fe, delay_s=0.0003
        )

    async def emit_processing_burst(
        self,
        items: Sequence[Tuple[int, int, int, int]],
        chunk_range: Tuple[int, int] = (1, 5),
        interleave_fe: bool = True,
        delay_s: float = 0.0002,
    ) -> None:
        for ch, pid, va, vx in items:
            self._apply_nrpn_to_state(ch & 0x7F, pid & 0x7F, va & 0x7F, vx & 0x7F)
        payload = self.encode_nrpn_stream(items, running_status=True)
        await self._send_fragmented(
            payload, chunk_range=chunk_range, interleave_fe=interleave_fe, delay_s=delay_s
        )

    async def emit_meters(self) -> None:
        if self._active_writer is not None and not self._active_writer.is_closing():
            await self._send_sysex_atomic(self._active_writer, self.build_meter_frame())
            self.meter_frames_tx_count += 1


def _self_check() -> None:
    """Fast deterministic unit check against official Qu_MIDI_Protocol_V1.9.pdf examples."""
    # Page 11 worked example: 7-bit-ized [0x20, 0x7C, 0x00] -> 0x7C80 -> -3.5 dB
    unpacked = unpack_7bit_qu_meters(bytes([0x20, 0x7C, 0x00]))
    assert unpacked == bytes([0x7C, 0x80]), f"unexpected unpack: {unpacked.hex()}"
    repacked = pack_7bit_qu_meters(unpacked)
    assert repacked == bytes([0x20, 0x7C, 0x00]), f"unexpected repack: {repacked.hex()}"
    assert db_to_meter_u16(-3.5) == 0x7C80

    emu = Qu24HardwareEmulator(midi_ch_1based=4, fw_version="1.9", udp_port=0)
    assert emu.midi_ch == 0x03
    id_rep = emu.build_identity_reply()
    assert len(id_rep) == 14 and id_rep[8:13] == bytes([0x03, 0x11, 0x02, 1, 9])
    end_rep = emu.build_end_sync_reply()
    assert len(end_rep) == 11 and end_rep[8:] == bytes([0x03, 0x14, 0xF7])

    meter_frame = emu.build_meter_frame()
    assert meter_frame.startswith(AH_SYSEX_PREFIX + bytes([0x03, 0x13])) and meter_frame[-1] == 0xF7
    raw_meters = unpack_7bit_qu_meters(meter_frame[10:-1])
    assert len(raw_meters) == QU24_METER_TOTAL_COUNT * 2
    lr_l_u16 = struct.unpack_from(">H", raw_meters, (QU24_METER_LR_OFFSET + 5) * 2)[0]
    lr_l_db = (lr_l_u16 - 0x8000) / 256.0
    assert abs(lr_l_db - emu.master_meter_l_db) < 0.01

    # Verify strict validator rejects 0x5F, 0x7F boolean, 0x60 send VX, Pan > 0x4A, LM/HM type, GEQ > 0x1B
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x5F, 0x00, 0x00)
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x11, 0x7F, 0x00)
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x20, 0x62, 0x60)
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x16, 0x4B, 0x07)
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x08, 0x06, 0x07)
    emu._validate_and_apply_nrpn(0x03, 0x67, 0x70, 0x40, 0x1C)
    emu._validate_and_apply_nrpn(0x03, 0x20, 0x14, 0x01, 0x07)
    assert len(emu.violations) == 7, f"expected 7 violations, got {len(emu.violations)}: {emu.violations}"
    assert emu.shutdown_attempts == 1
    print(f"Qu-24 Emulator self-check OK (meter frame={len(meter_frame)} bytes, {len(emu.violations)}/7 invalid frames caught)")


async def _run_server(args: argparse.Namespace) -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    emu = Qu24HardwareEmulator(
        host=args.host,
        port=args.port,
        udp_port=args.udp_port,
        midi_ch_1based=args.midi_ch,
        fw_version=args.fw,
        demo_moves=args.demo_moves,
    )
    await emu.start()
    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    try:
        await stop_event.wait()
    except KeyboardInterrupt:
        pass
    finally:
        await emu.stop()
        LOGGER.info("Qu-24 Emulator stopped cleanly.")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Independent Allen & Heath Qu-24 V1.9+ TCP 51325 + UDP 51320 Hardware Emulator"
    )
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default 127.0.0.1)")
    parser.add_argument("--port", type=int, default=51325, help="TCP MIDI port (default 51325)")
    parser.add_argument(
        "--udp-port",
        type=int,
        default=51320,
        help="UDP discovery port (default 51320, 0 to disable)",
    )
    parser.add_argument(
        "--midi-ch",
        type=int,
        default=4,
        help="1-indexed Qu MIDI channel (default 4 => 0x03)",
    )
    parser.add_argument("--fw", default="1.9", help="Firmware version string (default 1.9)")
    parser.add_argument(
        "--demo-moves",
        action="store_true",
        help="Periodically emit demo fader sweeps (off by default for deterministic tests)",
    )
    parser.add_argument(
        "--self-check",
        action="store_true",
        help="Run built-in spec verification self-check and exit",
    )
    args = parser.parse_args()
    if args.self_check:
        _self_check()
        return
    try:
        asyncio.run(_run_server(args))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
