import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const KB = 1024
const MB = 1024 * KB
const GB = 1024 * MB

async function createFiles(root, directoryCount, fileCount, size, extensions = ['.dat']) {
  const directories = []
  for (let index = 0; index < directoryCount; index += 1) {
    const directory = path.join(root, `dir-${String(index).padStart(4, '0')}`)
    await fs.mkdir(directory, { recursive: true })
    directories.push(directory)
  }
  const payload = Buffer.alloc(size, 0x61)
  for (let index = 0; index < fileCount; index += 1) {
    const directory = directories[index % directories.length]
    const extension = extensions[index % extensions.length]
    await fs.writeFile(path.join(directory, `file-${String(index).padStart(6, '0')}${extension}`), payload)
  }
}

async function createSparseFile(filePath, size) {
  const handle = await fs.open(filePath, 'w')
  try {
    await handle.truncate(size)
  } finally {
    await handle.close()
  }
}

export async function generateFixtures(basePath = path.join(os.tmpdir(), `localflow-acceptance-${Date.now()}`)) {
  const disk = await fs.statfs(path.parse(basePath).root)
  const freeBytes = Number(disk.bavail) * Number(disk.bsize)
  if (freeBytes < 10 * GB) throw new Error(`Insufficient free disk space: ${freeBytes}`)
  await fs.mkdir(basePath, { recursive: true })

  const fixtures = {
    root: basePath,
    empty: path.join(basePath, 'A-empty'),
    basic: path.join(basePath, 'B-basic'),
    deep: path.join(basePath, 'C-deep'),
    dense: path.join(basePath, 'D-dense-10000'),
    metadata: path.join(basePath, 'E-metadata-30000'),
    large: path.join(basePath, 'F-large-boundary'),
    mixed3gb: path.join(basePath, 'G-mixed-3gb'),
    special: path.join(basePath, 'H-special'),
    abnormal: path.join(basePath, 'I-abnormal')
  }
  await Promise.all(Object.values(fixtures).slice(1).map((directory) => fs.mkdir(directory, { recursive: true })))

  const extensions = ['.txt', '.json', '.png', '.jpg', '.mp4', '.zip', '.pdf', '.mp3', '.ts', '']
  await createFiles(fixtures.basic, 10, 100, 512, extensions)

  for (let chain = 0; chain < 10; chain += 1) {
    let current = path.join(fixtures.deep, `chain-${chain}`)
    for (let depth = 0; depth < 10; depth += 1) {
      current = path.join(current, `level-${depth}`)
      await fs.mkdir(current, { recursive: true })
      for (let file = 0; file < 10; file += 1) {
        await fs.writeFile(path.join(current, `deep-${chain}-${depth}-${file}.txt`), Buffer.alloc(256 + file))
      }
    }
  }

  await createFiles(fixtures.dense, 500, 10_000, 1024, ['.txt', '.json'])
  await createFiles(fixtures.metadata, 600, 30_000, 1024, ['.txt', '.json', '.jpg', '.zip'])

  await createSparseFile(path.join(fixtures.large, 'below.bin'), 100 * MB - 1)
  await createSparseFile(path.join(fixtures.large, 'equal.bin'), 100 * MB)
  await createSparseFile(path.join(fixtures.large, 'above.bin'), 100 * MB + 1)
  await fs.writeFile(path.join(fixtures.large, 'small.txt'), 'small')

  await createFiles(fixtures.mixed3gb, 100, 3_000, 4096, extensions)
  await createSparseFile(path.join(fixtures.mixed3gb, 'large-a.bin'), GB)
  await createSparseFile(path.join(fixtures.mixed3gb, 'large-b.bin'), GB)
  await createSparseFile(path.join(fixtures.mixed3gb, 'large-c.bin'), GB)

  const specialNames = [
    '中文 文件.txt',
    '日本語.json',
    'emoji-😀.txt',
    '多个.点.文件.name.md',
    '括号（测试）.pdf',
    'no-extension',
    '.hidden-file',
    `${'long-name-'.repeat(20)}.txt`
  ]
  for (const name of specialNames) await fs.writeFile(path.join(fixtures.special, name), name)
  await fs.mkdir(path.join(fixtures.special, '同名目录 A'), { recursive: true })
  await fs.mkdir(path.join(fixtures.special, '同名目录 B'), { recursive: true })
  await fs.writeFile(path.join(fixtures.special, '同名目录 A', 'same.txt'), 'A')
  await fs.writeFile(path.join(fixtures.special, '同名目录 B', 'same.txt'), 'B')
  let deepSpecial = fixtures.special
  for (let depth = 0; depth < 12; depth += 1) {
    deepSpecial = path.join(deepSpecial, `深层-${depth}`)
    await fs.mkdir(deepSpecial, { recursive: true })
  }
  await fs.writeFile(path.join(deepSpecial, '终点.txt'), 'deep')

  await createFiles(fixtures.abnormal, 100, 5_000, 2048, ['.txt'])
  try {
    await fs.symlink(path.join(fixtures.abnormal, 'missing-target'), path.join(fixtures.abnormal, 'broken-link'))
    fixtures.symlinkCreated = true
  } catch {
    fixtures.symlinkCreated = false
  }

  return {
    ...fixtures,
    freeBytesBefore: freeBytes,
    sparseFiles: true
  }
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  console.log(JSON.stringify(await generateFixtures(process.argv[2]), null, 2))
}
