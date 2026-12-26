// Goodnight animals (snow island). Design: docs/design/ISLANDS.md. Placeholder until the game is built.
import { Lesson } from '../engine/lesson.js';
export default class NightLesson extends Lesson {
  promptText() { return 'Coming soon!'; }
  autoStep() {} // called once a second by tools/autoplay.js: do the next right thing (autoStep(true) = try a wrong one first)
}
