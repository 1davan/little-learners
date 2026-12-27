import { shorter } from './tracks-lod-core.js';
onmessage = ({ data: { id, geo, most } }) => { const ix = shorter(geo, most); postMessage({ id, ix }, [ix.buffer]); };
