import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foodNamed, PACKED, Pockets, shelve, tradeOf, type Good } from './goods.ts'
import { gone, sell, type Sales } from './pantry.ts'
import { CARE, lifePrice, metres, sites, wardOf } from './wards.ts'

test('real hospitals and urgent care count, and their departments, doctors and namesakes do not', () => {
  for (const name of ["St. Luke's Boise Medical Center", 'St. James Hospital', 'Baptist Hospital', 'Chinese Hospital', 'Saint Alphonsus Regional Medical Center']) assert.equal(wardOf('hospital', name), 'hospital', name)
  for (const name of ['Gregory Trapp, MD', 'Brekk Macpherson, NP', 'El Korah Shriners', 'St Lukes Auxiliary Gift Shop', "St. Luke's Surgery Center", 'Vanderbilt University Medical Center Intensive Care Unit', 'Sonora Regional Medical Center - Community Pharmacy Forest Road', 'Sonora Animal Hospital', 'Oak Psychiatric Hospital', 'GUIDED HEALING TRAILS']) assert.equal(wardOf('hospital', name), null, name)
  assert.equal(wardOf('urgent_care_clinic', 'Mercury Street Medical Group'), 'clinic')
  assert.equal(wardOf('emergency_or_urgent_care_facility', 'Ashley Westphal, Np'), null)
  assert.equal(wardOf('animal_hospital', 'Sonora Hospital'), null)
  assert.equal(tradeOf('hospital', 'hospital', 'St. James Hospital'), 'hospital')
})

test('one hospital stands for its whole site, under its own name', () => {
  const found = [
    { trade: 'hospital' as const, name: "St. Luke's Children's Hospital", at: [750, 268] as [number, number] },
    { trade: 'hospital' as const, name: "St. Luke's Boise Medical Center", at: [769, 241] as [number, number] },
    { trade: 'clinic' as const, name: 'Express Care', at: [700, 200] as [number, number] },
    { trade: 'hospital' as const, name: 'Saint Alphonsus Regional Medical Center', at: [-483, 218] as [number, number] },
  ]
  assert.deepEqual(sites(found, metres).map(({ name }) => name).sort(), ['Saint Alphonsus Regional Medical Center', "St. Luke's Boise Medical Center"])
})

test('a hospital sells one second life and strong medicine, and urgent care only the medicine', () => {
  const [hospital, clinic] = (['hospital', 'clinic'] as const).map((trade, i) => ({ trade, door: [i, 0] as [number, number], goods: [] as Good[] }))
  shelve([hospital, clinic], [0, 0])
  const label = (goods: Good[]) => goods.filter(({ gun, can, part }) => !gun && !can && !part).map(({ label }) => label)
  assert.deepEqual(label(hospital.goods), ['Second life', CARE.label])
  assert.deepEqual(label(clinic.goods), [CARE.label])
  let sales: Sales = {}
  for (const { label, stock } of hospital.goods.filter(({ stock }) => stock)) {
    for (let i = 0; i < stock!; i++) {
      assert.ok(!gone(sales, 'butte', 'St. James', label, stock))
      sales = sell(sales, 'butte', 'St. James', label, stock)
    }
    assert.ok(gone(sales, 'butte', 'St. James', label, stock))
  }
})

test('hospital medicine is the strongest thing in the pack and survives a save', () => {
  const strongest = Object.entries(PACKED).sort(([, a], [, b]) => b.heal - a.heal)[0][0]
  assert.equal(strongest, CARE.label)
  const pockets = Object.assign(new Pockets(), { health: 10, bleeding: 5, bag: [foodNamed(CARE.label)!] })
  pockets.perks.add('tough')
  pockets.eat(pockets.unwrap()!)
  assert.deepEqual([pockets.health, pockets.bleeding, pockets.bag.length], [160, 0, 0])
})

test('a second life costs more later in the run', () => {
  assert.deepEqual([undefined, 1, 2, 3, 4, 5, 9].map((stage) => lifePrice(stage)), [1500, 1500, 2000, 2500, 3000, 3000, 3000])
})
