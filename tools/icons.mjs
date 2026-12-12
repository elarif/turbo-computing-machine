import sharp from 'sharp'

await sharp('assets/logo.svg').resize(1024, 1024).png().toFile('assets/logo.png')
await sharp('assets/logo.svg').resize(512, 512).png().toFile('icons/icon-512.png')
await sharp('assets/logo.svg').resize(192, 192).png().toFile('icons/icon-192.png')
await sharp('assets/logo.svg').resize(180, 180).png().toFile('icons/icon-180.png')
await sharp('assets/maskable.svg').resize(512, 512).png().toFile('icons/icon-512-maskable.png')
console.log('icons ok')
