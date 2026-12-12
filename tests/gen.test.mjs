import { strict as assert } from 'node:assert'
import test, { after } from 'node:test'
import { SUM, PROD, levelConfig, genPage, countSolutions } from '../js/app.js'

function solutionIndices(vals, mode) {
  const set = new Set(vals)
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = mode === SUM ? vals[i] + vals[j] : vals[i] * vals[j]
      if (set.has(t)) return [i, j]
    }
  return null
}

test('la rampe de niveaux : 4 tuiles au départ, puis 6, 9, 12', () => {
  assert.equal(levelConfig(SUM, 1).tiles, 4)
  assert.equal(levelConfig(SUM, 2).tiles, 4)
  assert.equal(levelConfig(SUM, 3).tiles, 6)
  assert.equal(levelConfig(SUM, 4).tiles, 6)
  assert.equal(levelConfig(SUM, 5).tiles, 9)
  assert.equal(levelConfig(SUM, 7).tiles, 12)
  assert.equal(levelConfig(PROD, 1).tiles, 4)
})

test('le temps diminue avec le niveau', () => {
  assert.ok(levelConfig(SUM, 1).time > levelConfig(SUM, 10).time)
})

test('le plafond de nombres grimpe avec le niveau (addition)', () => {
  assert.ok(levelConfig(SUM, 2).cap > levelConfig(SUM, 1).cap)
})

const levels = [1, 2, 3, 5, 7, 10]

for (const mode of [SUM, PROD]) {
  for (const level of levels) {
    test(`mode=${mode} niveau ${level} : solution unique et bonne taille`, () => {
      for (let i = 0; i < 200; i++) {
        const vals = genPage(mode, level)
        assert.equal(countSolutions(vals, mode), 1)
        assert.equal(vals.length, levelConfig(mode, level).tiles, `tuiles: ${vals}`)
        const counts = new Map()
        for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1)
        assert.ok(Math.max(...counts.values()) <= 2, `trop de doublons: ${vals}`)
      }
    })
  }
  test(`mode=${mode} niveau 1 : petits nombres pour débutants`, () => {
    for (let i = 0; i < 100; i++) {
      const cap = levelConfig(mode, 1).cap
      const maxF = levelConfig(mode, 1).maxF
      for (const v of genPage(mode, 1)) {
        if (mode === SUM) assert.ok(v <= cap, `trop grand: ${v}`)
        else assert.ok(v <= Math.max(maxF * maxF, 6), `trop grand: ${v}`)
      }
    }
  })
  test(`mode=${mode} : pages variées au niveau 1`, () => {
    const seen = new Set()
    for (let i = 0; i < 200; i++) seen.add(JSON.stringify(genPage(mode, 1)))
    assert.ok(seen.size > 50, `pages variées attendues, obtenu ${seen.size}`)
  })
  test(`mode=${mode} : la solution n'occupe pas une position fixe`, () => {
    let firstTiles = 0
    for (let i = 0; i < 300; i++) {
      const [a, b] = solutionIndices(genPage(mode, 5), mode)
      if (a === 0 && b === 1) firstTiles++
    }
    assert.ok(firstTiles < 30, `solution aux 2 premières tuiles ${firstTiles}/300 fois`)
  })
}

after(() => console.log('selftest OK'))
