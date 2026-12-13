import { strict as assert } from 'node:assert'
import test, { after } from 'node:test'
import { SUM, PROD, VARIANTS, shapeTiles, genRound, countSolutions, answerOf } from '../js/app.js'

const combine = (op, x, y) => (op === SUM ? x + y : x * y)

function solutionIndices(vals, op) {
  const set = new Set(vals)
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++) {
      const t = combine(op, vals[i], vals[j])
      if (set.has(t)) return [i, j]
    }
  return null
}

// nombre de paires dont le résultat figure dans la liste (solution attendue : 1)
function relations(vals, op) {
  const set = new Set(vals)
  let n = 0
  for (let i = 0; i < vals.length; i++)
    for (let j = i + 1; j < vals.length; j++)
      if (set.has(combine(op, vals[i], vals[j]))) n++
  return n
}

const countValue = (vals, v) => vals.filter((x) => x === v).length

test('formes : carré, pentagone après 50 réussites, hexagone après 100', () => {
  assert.equal(shapeTiles(0), 4)
  assert.equal(shapeTiles(49), 4)
  assert.equal(shapeTiles(50), 5)
  assert.equal(shapeTiles(99), 5)
  assert.equal(shapeTiles(100), 6)
  assert.equal(shapeTiles(500), 6)
})

for (const [name, def] of Object.entries(VARIANTS)) {
  test(`variante ${name} : 4 grilles à réponse unique, réponses = puzzle final`, () => {
    for (const solves of [0, 60, 120]) {
      const tiles = shapeTiles(solves)
      for (let i = 0; i < 25; i++) {
        const round = genRound(name, 1 + (i % 10), solves)
        assert.ok(round, 'manche générée')
        assert.equal(round.boards.length, 4)
        assert.equal(round.answers.length, 4)
        assert.equal(round.finalVals.length, 4)
        round.boards.forEach((board, b) => {
          assert.equal(board.length, tiles)
          assert.equal(countSolutions(board, def.op), 1)
          const answer = round.answers[b]
          assert.equal(answerOf(board, def.op), answer, 'réponse de la planche')
          assert.equal(countValue(board, answer), 1, 'une seule tuile à taper')
        })
        assert.deepEqual(
          [...round.answers].sort((x, y) => x - y),
          [...round.finalVals].sort((x, y) => x - y),
          'réponses = valeurs du puzzle final',
        )
        assert.equal(relations(round.finalVals, def.op), 1, 'une seule relation dans le final')
        const finalAnswer = answerOf(round.finalVals, def.op)
        assert.ok(finalAnswer != null, 'puzzle final résoluble')
        assert.equal(countValue(round.finalVals, finalAnswer), 1, 'une seule tuile finale à taper')
      }
    }
  })
}

test('valeurs dans la plage de chaque variante', () => {
  for (let i = 0; i < 15; i++) {
    for (const v of genRound('add10', 1, 0).boards.flat()) assert.ok(v <= 10, `add10: ${v}`)
    for (const v of genRound('add20', 1, 0).boards.flat()) assert.ok(v <= 20, `add20: ${v}`)
    for (const v of genRound('add100', 1, 0).boards.flat()) assert.ok(v <= 100, `add100: ${v}`)
  }
})

test('mult A : un facteur dans la table 2-5, l autre de 2 à 10', () => {
  for (let i = 0; i < 40; i++) {
    for (const board of genRound('multA', 1, 0).boards) {
      const [a, b] = solutionIndices(board, PROD)
      const f = [board[a], board[b]].sort((x, y) => x - y)
      assert.ok(f[0] >= 2 && f[1] <= 10 && f[0] <= 5, `facteurs ${f}`)
    }
  }
})

test('mult B : facteurs de 2 à 10', () => {
  for (let i = 0; i < 40; i++) {
    for (const board of genRound('multB', 1, 0).boards) {
      const [a, b] = solutionIndices(board, PROD)
      const f = [board[a], board[b]].sort((x, y) => x - y)
      assert.ok(f[0] >= 2 && f[1] <= 10, `facteurs ${f}`)
    }
  }
})

after(() => console.log('selftest OK'))
