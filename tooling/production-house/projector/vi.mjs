// PH-UI-001. Vietnamese for every English sentence of the interface, one table per area of the app.
import shell from './vi-shell.mjs';
import labels from './vi-labels.mjs';
import library from './vi-library.mjs';
import sound from './vi-sound.mjs';
import app from './vi-app.mjs';
import schedule from './vi-schedule.mjs';
import feedback from './vi-feedback.mjs';
import content from './vi-content.mjs';

export const tables = { shell, labels, library, sound, app, schedule, feedback, content };
export default Object.assign({}, ...Object.values(tables));
