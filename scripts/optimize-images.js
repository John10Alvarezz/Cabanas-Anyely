import fs from 'fs'
import path from 'path'
import sharp from 'sharp'

const folders = ['cabanas', 'tinajas', 'paisajes']

async function optimizeFolder(folderName) {
  const rawDir = path.resolve('assets-raw', folderName)
  const publicDir = path.resolve('public', folderName)
  const sourceDir = fs.existsSync(rawDir) ? rawDir : publicDir

  if (!fs.existsSync(sourceDir)) return
  fs.mkdirSync(publicDir, { recursive: true })

  const files = fs.readdirSync(sourceDir)
  for (const file of files) {
    if (/\.(jpg|jpeg|png)$/i.test(file)) {
      const inputPath = path.join(sourceDir, file)
      const parsed = path.parse(file)
      const outputPath = path.join(publicDir, `${parsed.name}.webp`)

      const originalStats = fs.statSync(inputPath)

      await sharp(inputPath)
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toFile(outputPath)

      const newStats = fs.statSync(outputPath)
      const savings = (((originalStats.size - newStats.size) / originalStats.size) * 100).toFixed(1)
      console.log(`[OPTIMIZED] ${file} (${(originalStats.size / 1024).toFixed(0)} KB) -> ${parsed.name}.webp (${(newStats.size / 1024).toFixed(0)} KB) [${savings}% saved]`)
    }
  }
}

async function run() {
  console.log('Starting image optimization to WebP (assets-raw -> public)...')
  for (const folder of folders) {
    await optimizeFolder(folder)
  }
  console.log('Finished image optimization!')
}

run().catch(console.error)
