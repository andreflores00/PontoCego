"""
gerar_sons.py — gera os efeitos sonoros do jogo Ponto Cego (assets/sfx/*.wav)

Todos os sons são sintetizados por código (ondas sinusoidais/quadradas com
envolvente simples), por isso são originais e não usam material de terceiros.

Uso (na pasta do projeto):  python ferramentas/gerar_sons.py
"""
import math
import random
import struct
import wave

PASTA = 'assets/sfx/'
SR = 22050  # frequência de amostragem (Hz)


def guardar(nome, amostras):
    """Escreve uma lista de amostras (-1..1) num ficheiro WAV mono de 16 bits."""
    w = wave.open(PASTA + nome, 'w')
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(b''.join(struct.pack('<h', int(32767 * max(-1, min(1, a)))) for a in amostras))
    w.close()


def tom(segmentos, vol=0.3, quadrada=False):
    """
    Gera um som a partir de segmentos (freq_inicial, freq_final, duração em s).
    A frequência varia linearmente em cada segmento; há fade-in/out curtos.
    quadrada=True mistura onda quadrada e sinusoidal (som mais "eletrónico").
    """
    out = []
    for f0, f1, dur in segmentos:
        n = int(SR * dur)
        fase = 0
        for i in range(n):
            f = f0 + (f1 - f0) * i / n
            fase += 2 * math.pi * f / SR
            env = min(1, i / 200) * min(1, (n - i) / 400)
            s = math.sin(fase)
            if quadrada:
                s = (1 if s > 0 else -1) * 0.5 + s * 0.5
            out.append(vol * env * s)
    return out


def motor():
    """Zumbido do motor: 110 Hz + harmónicos, 1 s exato para poder tocar em ciclo."""
    out = []
    for i in range(SR):
        t = i / SR
        s = 0.6 * math.sin(2 * math.pi * 110 * t) + 0.3 * math.sin(2 * math.pi * 220 * t) \
            + 0.15 * math.sin(2 * math.pi * 330 * t)
        s *= 0.85 + 0.15 * math.sin(2 * math.pi * 20 * t)
        out.append(0.35 * s)
    return out


if __name__ == '__main__':
    random.seed(1)
    guardar('collect.wav', tom([(660, 660, 0.06), (990, 990, 0.1)], 0.35, True))
    guardar('switch.wav', tom([(300, 600, 0.08)], 0.25, True))
    guardar('alarm.wav', tom([(880, 440, 0.25), (880, 440, 0.25)], 0.3, True))
    guardar('win.wav', tom([(523, 523, 0.12), (659, 659, 0.12), (784, 784, 0.25)], 0.35, True))
    guardar('click.wav', tom([(500, 500, 0.04)], 0.2, True))
    guardar('porta.wav', tom([(400, 800, 0.15), (800, 1200, 0.15)]))
    guardar('erro.wav', tom([(220, 180, 0.18), (180, 150, 0.22)]))
    guardar('motor.wav', motor())
    print('Sons gerados em', PASTA)
