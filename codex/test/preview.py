"""Encode the WPF frames produced by motion.ps1 -Preview."""
from pathlib import Path
from tempfile import gettempdir
from PIL import Image

dst = Path(__file__).resolve().parents[1] / 'CLIP-Transition.gif'
frames = []
for i in range(62):
    with Image.open(Path(gettempdir()) / 'CLIP-frames' / ('frame-%02d.png' % i)) as im:
        frames.append(im.convert('RGB'))

# Give both rest states a readable pause without slowing the spring down.
keys = [0] + [i for i in range(1, 31) if i % 6 != 3] + [i for i in range(32, 56) if (i - 31) % 6 != 3]
lengths = [20] * len(keys)
lengths[0], lengths[keys.index(30)] = 900, 1450
frames[0].save(dst, save_all=True, append_images=[frames[k] for k in keys[1:]],
               duration=lengths, optimize=True, loop=0, disposal=1)
with Image.open(dst) as result:
    assert result.n_frames >= 30
    print(result.n_frames, result.size, dst.name)
