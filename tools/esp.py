"""Minimal TES5/SSE plugin reader: enough to pull COBJ recipes, names and perks."""
import struct
import zlib

# Standard load-order prefixes for masters, so FormIDs line up with the xlsx exports
# and with the vanilla item map.
MASTER_PREFIX = {
    "skyrim.esm": 0x00,
    "update.esm": 0x01,
    "dawnguard.esm": 0x02,
    "hearthfires.esm": 0x03,
    "dragonborn.esm": 0x04,
}


def _subrecords(data):
    i, big = 0, None
    while i < len(data):
        typ = data[i:i + 4].decode("latin-1")
        size = struct.unpack_from("<H", data, i + 4)[0]
        i += 6
        if typ == "XXXX":
            big = struct.unpack_from("<I", data, i)[0]
            i += size
            continue
        if big is not None:
            size, big = big, None
        yield typ, data[i:i + size]
        i += size


def _zstr(b):
    return b.split(b"\0", 1)[0].decode("cp1252", errors="replace")


class Plugin:
    def __init__(self, path, self_prefix):
        self.self_prefix = self_prefix
        self.masters = []
        self.records = []  # (type, formid, {sub: [values]})
        with open(path, "rb") as f:
            self.buf = f.read()
        self._parse()

    def norm(self, fid):
        """Map a file-local FormID to a load-order-normalized FormID string."""
        idx = fid >> 24
        if idx < len(self.masters):
            prefix = MASTER_PREFIX.get(self.masters[idx].lower(), 0xFE)
        else:
            prefix = self.self_prefix
        return "%02X%06X" % (prefix, fid & 0xFFFFFF)

    def _parse(self):
        buf = self.buf
        # TES4 header
        size = struct.unpack_from("<I", buf, 4)[0]
        for typ, d in _subrecords(buf[24:24 + size]):
            if typ == "MAST":
                self.masters.append(_zstr(d))
        self._walk(24 + size, len(buf))

    def _walk(self, start, end):
        buf, i = self.buf, start
        while i < end:
            typ = buf[i:i + 4].decode("latin-1")
            size = struct.unpack_from("<I", buf, i + 4)[0]
            if typ == "GRUP":
                self._walk(i + 24, i + size)
                i += size
                continue
            flags, fid = struct.unpack_from("<II", buf, i + 8)
            data = buf[i + 24:i + 24 + size]
            if flags & 0x00040000:
                data = zlib.decompress(data[4:])
            subs = {}
            for st, sd in _subrecords(data):
                subs.setdefault(st, []).append(sd)
            self.records.append((typ, fid, subs))
            i += 24 + size

    def names(self):
        """{normFormID: (type, editorID, fullName)} for every record in the plugin."""
        out = {}
        for typ, fid, s in self.records:
            edid = _zstr(s["EDID"][0]) if "EDID" in s else ""
            full = _zstr(s["FULL"][0]) if "FULL" in s else ""
            out[self.norm(fid)] = (typ, edid, full)
        return out

    def recipes(self):
        out = []
        for typ, fid, s in self.records:
            if typ != "COBJ":
                continue
            edid = _zstr(s["EDID"][0]) if "EDID" in s else ""
            items = []
            for d in s.get("CNTO", []):
                ifid, cnt = struct.unpack_from("<Ii", d)
                items.append((self.norm(ifid), cnt))
            conds = []
            for d in s.get("CTDA", []):
                if len(d) < 32:
                    continue
                op = d[0] >> 5
                comp_flags = d[0] & 0x1F
                val = struct.unpack_from("<f", d, 4)[0]
                func = struct.unpack_from("<H", d, 8)[0]
                p1 = struct.unpack_from("<I", d, 12)[0]
                conds.append({"op": op, "flags": comp_flags, "val": val, "func": func, "p1": p1})
            cnam = struct.unpack_from("<I", s["CNAM"][0])[0] if "CNAM" in s else None
            bnam = struct.unpack_from("<I", s["BNAM"][0])[0] if "BNAM" in s else None
            nam1 = struct.unpack_from("<H", s["NAM1"][0])[0] if "NAM1" in s else 1
            out.append({
                "fid": self.norm(fid),
                "edid": edid,
                "items": items,
                "conds": conds,
                "out": self.norm(cnam) if cnam else None,
                "station": self.norm(bnam) if bnam else None,
                "count": nam1,
            })
        return out
