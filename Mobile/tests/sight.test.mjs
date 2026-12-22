import test from 'node:test'
import assert from 'node:assert/strict'
import {clearLine} from '../src/sim/layout.ts'

test('drawn scenery stops sight and gunfire',()=>{
  // Across the clock tower, Dry Dock to Lantern Row.
  assert.equal(clearLine({x:-18,z:32.5},{x:-5,z:33}),false)
  // Through the clinic's west wall.
  assert.equal(clearLine({x:-13.5,z:68},{x:-3,z:80}),false)
  // Across the tower between the dock and the rooftop garden.
  assert.equal(clearLine({x:5,z:137},{x:20,z:125}),false)
})
