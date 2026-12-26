import * as T from 'three';
import type { World } from '../../world/world.ts';
import type { Grip, Touch } from '../hands.ts';
import type { Sound } from '../sound.ts';

const SAY = {
  ru: { spin: 'Покрутите', needle: 'Поставить иглу', b: ['Снять', 'Поставить бусину', 'Догоните'] },
  en: { spin: 'Give it a spin', needle: 'Drop the needle', b: ['Take the shot', 'Place a bead', 'Catch them'] },
};

/** Пластинка: диск прилипает к пальцу, иглу можно переставить, бюст отзывается на касание. На стороне Б у касания своё дело. */
export const deckGrip = (w: World, sound: Sound): Grip => {
  const d = w.deck,
    q = new T.Vector2(),
    tip = new T.Vector3();
  let mode: 'disc' | 'needle' | 'wait' | null = null,
    told = 0,
    acted = -1,
    string = -1;
  const say = () => SAY[document.documentElement.lang === 'en' ? 'en' : 'ru'];
  const needle = (t: Touch) => !d.busy && Math.sqrt(t.ray.ray.distanceSqToPoint(d.tip(tip))) < (t.touch ? 0.03 : 0.02);
  const disc = (t: Touch) => !d.busy && d.spot(t.ray.ray, q) !== null && q.length() < 0.16;
  return {
    on: (s) => s === 'about',
    over: (t) => {
      if (mode === 'needle' || needle(t)) {
        d.over(null);
        return say().needle;
      }
      const face = mode === null ? d.near(t.ray.ray) : null;
      if (face) {
        d.over(null);
        const s = Math.floor(face.y * 60);
        if (s !== string) {
          sound.note((face.y - 0.09) * 13, 0.4);
          d.poke(face, 0.55);
        }
        string = s;
        return true;
      }
      string = -1;
      const on = disc(t);
      d.over(on ? q : null);
      if (!on) return false;
      // подсказка у курсора живёт, пока гость сам не попробовал
      if (d.up === 1) return acted === d.track ? true : say().b[d.track]!;
      return told < 1 ? say().spin : true;
    },
    down: (t) => {
      if (needle(t)) {
        mode = 'needle';
        d.lift();
        if (d.spot(t.ray.ray, q)) d.lead(q);
        return true;
      }
      const face = d.near(t.ray.ray);
      if (face) {
        d.poke(face);
        sound.note((face.y - 0.09) * 13, 1);
        return true;
      }
      if (!disc(t)) return false;
      // палец может просто листать страницу: диск берём чуть позже
      mode = t.touch ? 'wait' : 'disc';
      if (mode === 'disc') d.grab(q);
      return true;
    },
    move: (t) => {
      if (!d.spot(t.ray.ray, q)) return;
      if (mode === 'needle') return d.lead(q);
      if (mode === 'wait' && Math.abs(t.ox) > 6) {
        mode = 'disc';
        return d.grab(q);
      }
      if (mode === 'disc') d.drag(q);
    },
    frame: (_, t) => {
      if (mode === 'wait' && t && t.held > 110 && d.spot(t.ray.ray, q)) {
        mode = 'disc';
        d.grab(q);
      }
      if (!w.pointer.inside && mode === null) d.over(null);
    },
    up: (t, tap) => {
      if (mode === 'needle') d.land();
      if (mode === 'disc') {
        d.free();
        told++;
      }
      if (tap && (mode === 'disc' || mode === 'wait') && disc(t) && d.act(q)) acted = d.track;
      mode = null;
    },
    leave: () => {
      if (mode === 'needle') d.land();
      d.free();
      d.over(null);
      mode = null;
      told = 0;
      acted = -1;
    },
  };
};
