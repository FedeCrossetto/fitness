import { describe, expect, it } from 'vitest';
import { exerciseVideo } from './exerciseVideo';

describe('exerciseVideo', () => {
  it('reconoce los archivos propios', () => {
    expect(exerciseVideo('5a82b8c5-dd5d/3f0a-11.mp4')).toEqual({ kind: 'file', path: '5a82b8c5-dd5d/3f0a-11.mp4' });
  });
  it('reconoce YouTube en todas sus formas', () => {
    for (const url of ['https://youtu.be/_P1Vf8R10rM', 'https://www.youtube.com/watch?v=_P1Vf8R10rM&t=3', 'https://m.youtube.com/watch?app=x&v=_P1Vf8R10rM', 'https://youtube.com/shorts/_P1Vf8R10rM?a=1']) {
      expect(exerciseVideo(url)).toEqual({ kind: 'youtube', id: '_P1Vf8R10rM', url: 'https://www.youtube.com/watch?v=_P1Vf8R10rM' });
    }
  });
  it('deja pasar otros enlaces y descarta lo que no es un video', () => {
    expect(exerciseVideo('https://vimeo.com/1')).toEqual({ kind: 'link', url: 'https://vimeo.com/1' });
    for (const value of [null, '', '  ', 'hola', '../x.mp4', 'javascript:alert(1)']) expect(exerciseVideo(value)).toBeNull();
  });
});
