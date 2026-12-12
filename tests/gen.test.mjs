import { strict as assert } from 'node:assert'
import test, { after } from 'node:test'
import { SUM, PROD, genPage, countSolutions, FALLBACK } from '../js/app.js'

function solutionIndices(vals, mode) {
  const set = new Set(vals)
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = mode === SUM ? vals[i] + vals[j] : vals[i] * vals[j]
      if (set.has(t)) return [i, j]
    }
  return null
}

const levels = [1, 2, 5, 10, 20, 40]

after(() => console.log('selftest OK'))

for (const mode of [SUM, PROD]) {
  for (const level of levels) {
    test(`mode=${mode} niveau ${level} génère des pages à solution unique`, () => {
      for (let i = 0; i < 200; i++) {
        const vals = genPage(mode, level)
        assert.equal(countSolutions(vals, mode), 1)
        assert.equal(new Set(vals).size, vals.length, 'valeurs distinctes')
      }
    })
  }
  test(`mode=${mode} : pages variées au niveau 1 (pas de repli constant)`, () => {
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
  test(`fallback mode=${mode}`, () => {
    assert.equal(countSolutions(FALLBACK[mode], mode), 1)
  })
}
