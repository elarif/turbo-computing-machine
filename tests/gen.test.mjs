import { strict as assert } from 'node:assert'
import test, { after } from 'node:test'
import { SUM, PROD, TABLES, levelConfig, genPage, countSolutions } from '../js/app.js'

function solutionIndices(vals, mode) {
  const set = new Set(vals)
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = mode === SUM ? vals[i] + vals[j] : vals[i] * vals[j]
      if (set.has(t)) return [i, j]
    }
  return null
}

// gagner en piochant les 2 tuiles les plus basses (ou les plus hautes) = triche
function trivialWin(vals, mode) {
  const sorted = [...vals].sort((a, b) => a - b)
  const pair = (x, y) => (mode === SUM ? x + y : x * y)
  const n = sorted.length
  return (
    vals.includes(pair(sorted[0], sorted[1])) ||
    vals.includes(pair(sorted[n - 2], sorted[n - 1]))
  )
}

test('multiplication révision : table et facteur k aléatoires à chaque niveau', () => {
  for (const level of [1, 25, 50, 51, 100, 101, 999]) {
    assert.equal(levelConfig(PROD, level).table, 0, `niveau ${level}`)
  }
})

test('apprentissage : la table tourne de 2 à 10 à chaque niveau (1-50), puis révision', () => {
  for (let level = 1; level <= 50; level++) {
    assert.equal(levelConfig(TABLES, level).table, 2 + (level - 1) % 9, `niveau ${level}`)
  }
  for (const level of [51, 100, 101, 999]) {
    assert.equal(levelConfig(TABLES, level).table, 0, `niveau ${level}`)
  }
})

test('formes : révision grandit par réussites, apprentissage par niveaux', () => {
  assert.equal(levelConfig(SUM, 1).tiles, 4)
  assert.equal(levelConfig(SUM, 2).tiles, 5)
  for (const level of [3, 5, 12, 30]) {
    assert.equal(levelConfig(SUM, level).tiles, 6)
    assert.equal(genPage(SUM, level).length, 6)
  }
  for (const [solves, tiles] of [[0, 4], [49, 4], [50, 5], [99, 5], [100, 6], [400, 6]]) {
    assert.equal(levelConfig(PROD, 1, solves).tiles, tiles, `${solves} réussites`)
    assert.equal(genPage(PROD, 1, solves).length, tiles)
  }
  for (const level of [1, 25, 50]) {
    assert.equal(levelConfig(TABLES, level).tiles, 4)
    assert.equal(genPage(TABLES, level).length, 4)
  }
  for (const level of [51, 100]) {
    assert.equal(levelConfig(TABLES, level).tiles, 5)
    assert.equal(genPage(TABLES, level).length, 5)
  }
  for (const level of [101, 999]) {
    assert.equal(levelConfig(TABLES, level).tiles, 6)
    assert.equal(genPage(TABLES, level).length, 6)
  }
})

test('le plafond de nombres grimpe avec le niveau (addition)', () => {
  assert.ok(levelConfig(SUM, 2).cap > levelConfig(SUM, 1).cap)
  assert.ok(levelConfig(SUM, 10).cap > levelConfig(SUM, 5).cap)
})

test('le temps par page est de 10 s partout', () => {
  for (const op of [SUM, PROD, TABLES]) {
    for (const level of [1, 2, 5, 12, 50, 51, 101]) {
      assert.equal(levelConfig(op, level).time, 10, `mode=${op} niveau ${level}`)
    }
  }
})

const levels = [1, 2, 5, 9, 10, 15, 51, 101]

for (const mode of [SUM, PROD, TABLES]) {
  for (const level of levels) {
    test(`mode=${mode} niveau ${level} : solution unique, ${levelConfig(mode, level).tiles} tuiles`, () => {
      for (let i = 0; i < 200; i++) {
        const vals = genPage(mode, level)
        assert.equal(countSolutions(vals, mode), 1)
        assert.equal(vals.length, levelConfig(mode, level).tiles)
        assert.ok(!trivialWin(vals, mode), `page gagnable sans réfléchir: ${vals}`)
      }
    })
  }
  test(`mode=${mode} niveau 1 : petits nombres pour débutants`, () => {
    const max = mode === SUM ? 8 : mode === TABLES ? 20 : 100
    for (let i = 0; i < 100; i++) {
      for (const v of genPage(mode, 1)) {
        assert.ok(v <= max, `trop grand: ${v}`)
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
    assert.ok(firstTiles < 150, `solution aux 2 premières tuiles ${firstTiles}/300 fois`)
  })
}

test('apprentissage niveau 12 : couvre la table par multiple k (2 à 10)', () => {
  const ks = new Set()
  for (let i = 0; i < 400; i++) {
    const vals = genPage(TABLES, 12)               // table de 4
    const [x, y] = solutionIndices(vals, TABLES)
    const t = vals[x] * vals[y]
    assert.equal(t % 4, 0, `produit ${t} hors table de 4`)
    ks.add(t / 4)
  }
  assert.ok(ks.size >= 7, `couverture table: ${ks.size}/9 k-valeurs`)
})

after(() => console.log('selftest OK'))
