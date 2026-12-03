// Usa o sharp já fornecido pelo Next.js. Não modifica o escudo original.
import sharp from 'sharp';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const source = 'public/fortalaka-escudo.jpeg';
const christmas = process.argv.includes('--christmas');
const hat = christmas ? await readFile(new URL('./assets/fortalaka-christmas-hat.svg', import.meta.url)) : null;
const prefix = christmas ? 'natal-v1-' : '';
const output = file => `public/pwa/${prefix}${file}`;
await mkdir('public/pwa', { recursive: true });
async function icon(size, normalRatio, maskable = false) {
  const ratio = christmas ? (maskable ? 0.46 : 0.69) : normalRatio;
  const side = Math.floor(size * ratio);
  const logo = await sharp(source).rotate().resize(side, side, { fit: 'contain' }).png().toBuffer();
  const layers = [{ input: logo, gravity: 'centre' }];
  if (hat) {
    const hatWidth = Math.floor(size * (maskable ? 0.34 : 0.43));
    const hatHeight = Math.round(hatWidth * 110 / 160);
    const resizedHat = await sharp(hat).resize(hatWidth, hatHeight).png().toBuffer();
    const anchor = Math.round(size * (maskable ? 0.362 : 0.316));
    layers[0] = { input: logo, left: Math.floor((size - side) / 2), top: anchor - Math.round(side * 0.078) };
    layers.push({ input: resizedHat, left: Math.round(size * 0.31), top: anchor - hatHeight });
  }
  return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
    .composite(layers).removeAlpha().png().toBuffer();
}

if (hat) await sharp(hat).png().toFile(output('hat.png'));
for (const size of [192, 512]) {
  await writeFile(output(`icon-${size}.png`), await icon(size, 0.92));
  // Toda a imagem fica dentro do círculo central seguro de raio 40%.
  await writeFile(output(`maskable-${size}.png`), await icon(size, 0.56, true));
}
await writeFile(output('apple-touch-icon.png'), await icon(180, 0.86));
const sizes = [16, 32, 48];
// O decoder ICO do Next.js exige PNG RGBA dentro do contêiner ICO.
const images = await Promise.all(sizes.map(async size => sharp(await icon(size, 0.92)).ensureAlpha().png().toBuffer()));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach((png, index) => {
  const entry = 6 + index * 16;
  header[entry] = sizes[index]; header[entry + 1] = sizes[index];
  header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
  offset += png.length;
});
await writeFile(output('favicon.ico'), Buffer.concat([header, ...images]));
console.log(christmas ? 'Assets natalinos gerados separadamente.' : 'Ícones oficiais gerados.');
