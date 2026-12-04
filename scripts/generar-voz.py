"""Genera public/navidad/voz/<clave>.mp3 para cada frase de src/navidad/frases.json.

Se ejecuta dentro de un contenedor (ver generar-voz.sh). Solo regenera las frases que han
cambiado (huella en src/navidad/voz-indice.json) y borra los audios de frases que ya no existen.
"""
import hashlib, json, os, subprocess, sys, tempfile, wave

import lameenc

MODELO = "/voces/es_ES-sharvard-medium.onnx"
AJUSTES = ["--speaker", "1", "--length-scale", "1.1", "--sentence-silence", "0.3"]
FRASES = "src/navidad/frases.json"
INDICE = "src/navidad/voz-indice.json"
SALIDA = "public/navidad/voz"

frases = json.load(open(FRASES, encoding="utf-8"))
indice = json.load(open(INDICE)) if os.path.exists(INDICE) else {}
comprobar = "--comprobar" in sys.argv


def huella(texto: str) -> str:
    base = "\n".join([texto, os.path.basename(MODELO), *AJUSTES])
    return hashlib.sha256(base.encode()).hexdigest()[:12]


nuevo, pendientes = {}, []
for clave, texto in frases.items():
    h = huella(texto)
    nuevo[clave] = h
    if indice.get(clave) != h or not os.path.exists(f"{SALIDA}/{clave}.mp3"):
        pendientes.append(clave)
sobran = [f for f in os.listdir(SALIDA) if f.endswith(".mp3") and f[:-4] not in frases]

if comprobar:
    if pendientes or sobran:
        print("Faltan o están viejos:", pendientes, "| sobran:", sobran)
        sys.exit(1)
    print(f"Voz al día ({len(frases)} frases)")
    sys.exit(0)

for clave in pendientes:
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        subprocess.run(["python", "-m", "piper", "-m", MODELO, *AJUSTES, "-f", tmp.name],
                       input=frases[clave].encode(), check=True, capture_output=True)
        w = wave.open(tmp.name)
        enc = lameenc.Encoder()
        enc.set_bit_rate(48)
        enc.set_in_sample_rate(w.getframerate())
        enc.set_channels(1)
        enc.set_quality(2)
        mp3 = enc.encode(w.readframes(w.getnframes())) + enc.flush()
    open(f"{SALIDA}/{clave}.mp3", "wb").write(mp3)
    print(f"  {clave}.mp3 ({len(mp3) // 1024} KB)")
for f in sobran:
    os.remove(f"{SALIDA}/{f}")
    print(f"  borrado {f}")

json.dump(dict(sorted(nuevo.items())), open(INDICE, "w"), indent=2)
open(INDICE, "a").write("\n")
print(f"Hecho: {len(pendientes)} generadas, {len(sobran)} borradas, {len(frases)} en total")
