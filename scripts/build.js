import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'

const root = process.cwd()
const dist = join(root, 'dist')

rmSync(dist, { recursive: true, force: true })

mkdirSync(dist, { recursive: true })

for (const entry of ['index.html', 'src', 'public']) {
  cpSync(join(root, entry), join(dist, entry), {
    recursive: true,
    filter: (source) => basename(source) !== '.DS_Store',
  })
}

console.log('Built static site in dist/')
