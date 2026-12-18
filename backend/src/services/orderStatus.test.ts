import { describe, expect, it } from 'vitest';
import { canTransition } from './orderStatus.js';

describe('order status machine', () => {
  it('allows only the next forward status', () => {
    expect(canTransition('placed', 'accepted')).toBe(true);
    expect(canTransition('accepted', 'rider_assigned')).toBe(true);
    expect(canTransition('rider_assigned', 'picked_up')).toBe(true);
    expect(canTransition('picked_up', 'delivered')).toBe(true);
  });
  it('rejects skips and backward moves', () => {
    expect(canTransition('placed', 'picked_up')).toBe(false);
    expect(canTransition('delivered', 'accepted')).toBe(false);
    expect(canTransition('cancelled', 'accepted')).toBe(false);
  });
  it('allows cancellation only from placed or accepted', () => {
    expect(canTransition('placed', 'cancelled')).toBe(true);
    expect(canTransition('accepted', 'cancelled')).toBe(true);
    expect(canTransition('rider_assigned', 'cancelled')).toBe(false);
  });
});
