import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Загрузка кусков мира. Текстуры уходят в видеокарту по одной за кадр, чтобы ни один кадр не споткнулся. */
export class Assets {
  private readonly gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly ktx: KTX2Loader;
  private readonly renderer: T.WebGLRenderer;
  readonly base: string;
  private readonly wait: { run: () => void }[] = [];
  private readonly seen = new Map<string, Promise<unknown>>();
  readonly phone: boolean;
  bytes = 0;

  constructor(renderer: T.WebGLRenderer, base: string, phone: boolean) {
    this.renderer = renderer;
    this.base = base;
    this.phone = phone;
    this.ktx = new KTX2Loader()
      .setTranscoderPath(`${base}basis/`)
      .setWorkerLimit(phone ? 2 : 4)
      .detectSupport(renderer);
  }

  private once<V>(key: string, make: () => Promise<V>): Promise<V> {
    const old = this.seen.get(key) as Promise<V> | undefined;
    if (old) return old;
    const p = make();
    this.seen.set(key, p);
    p.catch(() => this.seen.delete(key));
    return p;
  }

  model(name: string): Promise<GLTF> {
    return this.once(`m:${name}`, () => this.gltf.loadAsync(`${this.base}world/${name}.glb`));
  }

  texture(name: string, o: { small?: boolean; repeat?: boolean } = {}): Promise<T.Texture> {
    // телефону всегда хватает малой карты
    const file = o.small || this.phone ? `${name}.s` : name;
    return this.once(`t:${file}`, async () => {
      const t = await this.ktx.loadAsync(`${this.base}world/${file}.ktx2`);
      t.colorSpace = T.NoColorSpace;
      t.anisotropy = this.phone ? 4 : 8;
      if (o.repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
      await new Promise<void>((done) => this.wait.push({ run: () => (this.renderer.initTexture(t), done()) }));
      return t;
    });
  }

  drop(name: string) {
    if (this.phone) return;
    const p = this.seen.get(`t:${name}`) as Promise<T.Texture> | undefined;
    this.seen.delete(`t:${name}`);
    void p?.then((t) => t.dispose());
  }

  /** Коробки автомата приходят по одной: чужую карту возвращаем сразу, на телефоне тоже. */
  free(name: string) {
    const key = `t:${this.phone ? `${name}.s` : name}`,
      p = this.seen.get(key) as Promise<T.Texture> | undefined;
    this.seen.delete(key);
    void p?.then((t) => t.dispose());
  }

  /** Вызывается раз в кадр. */
  pump() {
    this.wait.shift()?.run();
  }
}
