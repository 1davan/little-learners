// Music corner: renders the instrument sounds off the main thread, so nothing stutters while the game opens.
import { render } from './music-synth.js';
self.onmessage = (e) => { const { id, sr } = e.data, x = render(id, sr); self.postMessage({ id, x }, [x.buffer]); };
