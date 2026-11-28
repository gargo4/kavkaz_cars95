import json, struct, sys
def read(p):
    b=open(p,'rb').read()
    magic,ver,ln=struct.unpack('<III',b[:12]); assert magic==0x46546C67
    off=12; js=None; bin_=b''
    while off<ln:
        cl,ct=struct.unpack('<II',b[off:off+8]); d=b[off+8:off+8+cl]
        if ct==0x4E4F534A: js=json.loads(d)
        elif ct==0x004E4942: bin_=d
        off+=8+cl
    return js,bin_
