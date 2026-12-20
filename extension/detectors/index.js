// Background detectors. To add one, create a file exporting { id, description, setup(api) } and list it here.
// api.getPin(tabId) -> pin or null, api.emit(tabId, { kind, level, message }), api.post(rawEvent)
import load from './load.js';
import http from './http.js';
import navigation from './navigation.js';
import audio from './audio.js';
import downloads from './downloads.js';

export default [load, http, navigation, audio, downloads];
