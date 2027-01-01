#!/usr/bin/env python3
"""Writes the GitHub project name into a signed APK so the app knows where to look for updates.
It goes in the spare part of the signing block, which Android allows, so the signature stays valid.
usage: stamp.py in.apk owner/name out.apk"""
import re, struct, sys
src, repo, dst = sys.argv[1:]
assert re.fullmatch(r'[\w.-]+/[\w.-]+', repo), 'project must look like owner/name'
b = open(src, 'rb').read(); e = b.rindex(b'PK\x05\x06'); cd = struct.unpack_from('<I', b, e + 16)[0]
assert b[cd - 16:cd] == b'APK Sig Block 42', 'this APK is not signed'
size = struct.unpack_from('<Q', b, cd - 24)[0]; start = cd - size - 8; body = b[start + 8:cd - 24]; pairs = []; i = 0
while i < len(body):
    n, key = struct.unpack_from('<QI', body, i)
    if key not in (0x42726577, 0x48525448): pairs.append((key, body[i + 12:i + 8 + n]))  # drop the old filler and name
    i += 8 + n
pairs.append((0x48525448, repo.encode()))
body = b''.join(struct.pack('<QI', len(v) + 4, k) + v for k, v in pairs)
fill = -(len(body) + 32 + 12) % 4096  # whole 4096-byte blocks, as the signing tool does
body += struct.pack('<QI', fill + 4, 0x42726577) + bytes(fill); size = struct.pack('<Q', len(body) + 24)
block = size + body + size + b'APK Sig Block 42'; end = bytearray(b[e:]); struct.pack_into('<I', end, 16, start + len(block))
open(dst, 'wb').write(b[:start] + block + b[cd:e] + end)
