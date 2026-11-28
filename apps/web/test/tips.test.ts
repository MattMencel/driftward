import { describe, expect, it } from 'vitest';
import { leadsTo } from '../src/tips';

describe('leadsTo', () => {
  it('lists the next level of the track and technologies that require it', () => {
    expect(leadsTo('ionDrive')).toContain('fusionDrive');
  });

  it('does not list technologies on other tracks', () => {
    expect(leadsTo('ionDrive').every((id) => id !== 'cruiser')).toBe(true);
  });
});
