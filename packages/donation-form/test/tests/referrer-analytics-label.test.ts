import { expect } from '@open-wc/testing';
import { referrerAnalyticsLabel } from '../../src/util/referrer-analytics-label';

describe('referrerAnalyticsLabel', () => {
  it('drops the uid and keeps ctx and the ref origin and path', () => {
    const label = referrerAnalyticsLabel(
      'ctx=page;uid=FAKE-UID-123;ref=https://archive.org/donate/?foo=bar#baz',
    );
    expect(label).to.equal('ctx=page;ref=https://archive.org/donate/');
    expect(label).not.to.contain('uid');
    expect(label).not.to.contain('FAKE-UID-123');
    expect(label).not.to.contain('foo=bar');
  });

  it('handles a missing uid', () => {
    expect(referrerAnalyticsLabel('ctx=banner;ref=https://archive.org/details/x')).to.equal(
      'ctx=banner;ref=https://archive.org/details/x',
    );
  });

  it('leaves out an unparseable ref', () => {
    expect(referrerAnalyticsLabel('ctx=page;uid=FAKE-UID-123;ref=not a url')).to.equal('ctx=page');
  });

  it('never returns a uid for a string with no ctx or ref', () => {
    expect(referrerAnalyticsLabel('uid=FAKE-UID-123')).to.equal('');
  });
});
