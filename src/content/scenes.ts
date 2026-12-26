/** Что видно на кадре: подписи для картинок без 3D, для соцсетей и для экранных дикторов. */
import type { SceneId } from '../world/film.ts';
import type { Text } from './text.ts';

export const SCENES: Partial<Record<SceneId, Text>> = {
  hero: { ru: 'Тёмный съёмочный павильон. Луч прибора освещает огромные красные буквы SAMANDAR, вокруг работает группа из голограмм', en: 'A dark film set. A lamp lights huge red letters spelling SAMANDAR while a crew of holograms works around them' },
  roof: { ru: 'Буквы SAMANDAR висят на тросах над крышей дома в разрезе', en: 'The letters SAMANDAR hang on ropes above the roof of a cutaway house' },
  house: { ru: 'Дом в разрезе, во всех комнатах горит свет, на крыше стоит имя SAMANDAR', en: 'A cutaway house with every room lit and the name SAMANDAR on its roof' },
  smile: { ru: 'Зуботехническая лаборатория, в центре светится огромная 3D-модель зубов', en: 'A dental lab with a giant glowing 3D model of teeth in the middle' },
  button: { ru: 'Офис с экранами, посреди него красная кнопка высотой по пояс', en: 'An office full of screens with a waist-high red button in the middle' },
  meeting: { ru: 'Жёлтая переговорная, на столе вместо людей огромный микрофон', en: 'A yellow meeting room with a giant microphone where people would sit' },
  vr: { ru: 'Синяя комната, в воздухе висит большой шлем виртуальной реальности', en: 'A blue room with a large virtual reality headset floating in the air' },
  softly: { ru: 'Красная гостиная, два кресла стоят друг напротив друга под лампой', en: 'A red living room with two armchairs facing each other under a lamp' },
  klawis: { ru: 'Библиотека с зелёной лампой, у стола стоит знак параграфа в рост человека', en: 'A library with a green lamp and a section sign as tall as a person' },
  photo: { ru: 'Фотолаборатория в красном свете, огромная плёночная камера и снимки на верёвке', en: 'A darkroom in red light, a giant film camera and prints on a line' },
  wash: { ru: 'Автомойка, синяя машина вся в пене', en: 'A car wash with a blue car covered in foam' },
  empty: { ru: 'Пустая комната с одной лампой, её ещё никто не занял', en: 'An empty room with a single lamp, still free' },
  server: { ru: 'Серверная, в стойках мигают огоньки', en: 'A server room with blinking racks' },
  machine: { ru: 'Красный торговый автомат, на полках коробки с проектами', en: 'A red vending machine with projects in boxes on its shelves' },
  crew: { ru: 'Пять голограмм одного человека на сцене: режиссёр, оператор, художник, инженер и осветитель', en: 'Five holograms of one person on a stage: director, camera operator, artist, engineer and gaffer' },
  services: { ru: 'Складские ворота подняты, внутри голограмма человека собирает из цветных деталей окно сайта', en: 'A loading dock with its door up, where a hologram of a man builds a website out of coloured parts' },
  steps: {
    ru: 'Перед тёмным домом на мокром полу цепочка: шары на нитях, картонная комната, растущие домино, мёртвая петля и рубильник',
    en: 'A chain on a wet floor in front of a dark house: hanging balls, a cardboard room, growing dominoes, a loop and a switch',
  },
  about: { ru: 'Проигрыватель, из пластинки поднимается бюст в красных наушниках', en: 'A record player with a bust in red headphones rising out of the vinyl' },
  faq: { ru: 'Тёмная комната с красным светом: в ванночке с водой проявляется снимок с ответом', en: 'A darkroom in red light: a print with the answer is developing in a tray of water' },
  yours: { ru: 'Дом целиком, место на крыше ждёт ваше название', en: 'The whole house with a place on the roof for your name' },
  vamos: { ru: 'Комната с раскрытым испанским веером и огромной кастаньетой', en: 'A room with an open Spanish fan and a giant castanet' },
  chat: { ru: 'Два стакана на верёвке, по ней едет записка', en: 'Two tin cans on a string with a note riding along it' },
  baburism: { ru: 'Галерея, перед картиной стоит большая лупа', en: 'A gallery with a big magnifying glass in front of a painting' },
  sentinel: { ru: 'Комната с датчиком, от него расходятся светящиеся волны', en: 'A room with a sensor sending out glowing waves' },
  wedding: { ru: 'Комната с раскрытым конвертом, из него поднимается приглашение', en: 'A room with an open envelope and an invitation rising out of it' },
  carsuper: { ru: 'Гараж, машина поднята на подъёмнике', en: 'A garage with a car on a lift' },
  ttyl: { ru: 'Хранилище с приоткрытой тяжёлой дверью', en: 'A vault with its heavy door ajar' },
};
