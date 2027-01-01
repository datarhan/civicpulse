import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { Sparkline } from '../../src/components/Charts'

const ultimaY = (props) => {
  const { container } = render(<Sparkline data={[44, 88, 81, 25]} fill={false} {...props} />)
  return Number(container.querySelector('path').getAttribute('d').split(',').at(-1))
}

describe('Sparkline', () => {
  it('sin decir nada, el mínimo de la serie toca el suelo', () => {
    expect(ultimaY({})).toBe(96)
  })
  it('desde cero, un saldo que no es cero no toca el suelo', () => {
    expect(ultimaY({ desdeCero: true })).toBeCloseTo(69.9, 1)
  })
})
