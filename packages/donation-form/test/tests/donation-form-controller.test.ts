/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, fixture, expect, elementUpdated, oneEvent } from '@open-wc/testing';

import '../../src/donation-form-controller';
import { DonationFormController } from '../../src/donation-form-controller';
import { MockGrecaptcha, MockGrecaptchaMode } from '../mocks/payment-clients/mock-grecaptcha';
import { HostingEnvironment } from '../../src/braintree-manager/braintree-interfaces';
import { MockEndpointManager } from '../mocks/mock-endpoint-manager';
import { MockPaymentClients } from '../mocks/mock-payment-clients';
import { ContactForm } from '../../src/form-elements/contact-form/contact-form';
import { fillInContactForm } from '../helpers/fillInContactForm';
import { promisedSleep } from '../../src/util/promisedSleep';
import { MockModalManager } from '../mocks/mock-modal-manager';
import { MockHostedFieldsClient } from '../mocks/payment-clients/mock-hostedfields-client';
import { DonationForm } from '../../src/donation-form';
import { PaymentSelector } from '../../src/form-elements/payment-selector';
import { DonationFormHeader } from '../../src/form-elements/header/donation-form-header';
import { DonationFormEditDonation } from '@internetarchive/donation-form-edit-donation';
import { MockPaymentFlowHandlers } from '../mocks/flow-handlers/mock-payment-flow-handlers';
import { MockAnalyticsManager } from '@internetarchive/analytics-manager/dist/test/mock-analytics-manager';

describe('Donation Form Controller', () => {
  beforeEach(() => {
    (window['grecaptcha' as any] as any) = new MockGrecaptcha(MockGrecaptchaMode.Success);
  });

  afterEach(() => {
    delete window['grecaptcha' as any];
  });

  it('has no shadowRoot', async () => {
    const el = (await fixture(html`
      <donation-form-controller></donation-form-controller>
    `)) as DonationFormController;

    expect(el.shadowRoot).to.equal(null);
  });

  it('logs the referrer analytics event without the uid and passes the full string to the backend', async () => {
    const events: any[] = [];
    const mockAnalytics = new MockAnalyticsManager();
    mockAnalytics.sendEventNoSampling = (e: any) => events.push(e);
    const controller = (await fixture(html`
      <donation-form-controller .analyticsHandler=${mockAnalytics}> </donation-form-controller>
    `)) as DonationFormController;

    const fullReferrer = 'ctx=page;uid=FAKE-UID-123;ref=https://archive.org/donate/?a=b';
    const setReferrerCalls: string[] = [];
    (controller as any).braintreeManager = { setReferrer: (r: string) => setReferrerCalls.push(r) };
    controller.referrer = fullReferrer;
    await elementUpdated(controller);

    const referrerEvents = events.filter(e => e.action === 'referrer');
    expect(referrerEvents.length).to.equal(1);
    expect(referrerEvents[0].label).to.equal('ctx=page;ref=https://archive.org/donate/');
    expect(referrerEvents[0].label).not.to.contain('uid');
    expect(setReferrerCalls).to.deep.equal([fullReferrer]);
  });

  it('skips the referrer analytics event when the referrer has nothing safe to log', async () => {
    const events: any[] = [];
    const mockAnalytics = new MockAnalyticsManager();
    mockAnalytics.sendEventNoSampling = (e: any) => events.push(e);
    const controller = (await fixture(html`
      <donation-form-controller .analyticsHandler=${mockAnalytics}> </donation-form-controller>
    `)) as DonationFormController;

    controller.referrer = 'uid=FAKE-UID-123';
    await elementUpdated(controller);

    expect(events.filter(e => e.action === 'referrer').length).to.equal(0);
  });

  it('can submit a donation', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const controller = (await fixture(html`
      <donation-form-controller .analyticsHandler=${mockAnalytics}> </donation-form-controller>
    `)) as DonationFormController;

    // configure the donation-form-controller
    const recaptchaElement = (await fixture(html` <div></div> `)) as HTMLElement;
    const endpointManager = new MockEndpointManager();
    const paymentClients = new MockPaymentClients();
    const modalManager = new MockModalManager();
    controller.paymentClients = paymentClients;
    controller.modalManager = modalManager;
    controller.environment = HostingEnvironment.Development;
    controller.recaptchaElement = recaptchaElement;
    controller.endpointManager = endpointManager;
    controller.braintreeAuthToken = 'foo';
    controller.recaptchaSiteKey = 'bar';
    controller.venmoProfileId = 'baz';
    controller.referrer = 'test-referrer';
    controller.loggedInUser = 'test-user';

    // grab some internal elements to interact with
    const donationForm: DonationForm = controller.querySelector('donation-form') as DonationForm;
    const paymentSelector: PaymentSelector = donationForm?.shadowRoot?.querySelector(
      'payment-selector',
    ) as PaymentSelector;
    const creditCardButton = paymentSelector?.shadowRoot?.querySelector('.credit-card-button');

    // click on the credit card button
    const ccClickEvent = new MouseEvent('click');
    creditCardButton?.dispatchEvent(ccClickEvent);

    // clicking on the credit card button will show the contact form so wait for it to be updated
    await elementUpdated(donationForm);
    await promisedSleep(100);
    const contactForm = document.querySelector('contact-form') as ContactForm;
    await fillInContactForm(contactForm);

    // verify the Donate button is still disabled
    const donateButton = donationForm?.shadowRoot?.querySelector(
      '#donate-button',
    ) as HTMLButtonElement;

    // simulates after the user has input all of the credit card fields
    const hostedFields = (await paymentClients.hostedFields.get()) as MockHostedFieldsClient;
    hostedFields.emitValidityChangedEvent(true);
    await promisedSleep(100);

    // verify that the donate button has become enabled and no request has been submitted
    expect(donateButton.disabled).to.equal(false);
    expect(endpointManager.requestSubmitted).to.equal(undefined);

    // click the donate button
    const donateClickEvent = new MouseEvent('click');
    donateButton?.dispatchEvent(donateClickEvent);
    await promisedSleep(100);

    expect(mockAnalytics.sendEventOptions?.action).to.equal('PaymentFlowStarted');

    // verify that a payload has been requested to be submitted to the backend
    expect(endpointManager.requestSubmitted).to.not.equal(undefined);
  });

  it('sends Viewed analytics when it first updates', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const analyticsCategory = 'FooCategory';
    (await fixture(html`
      <donation-form-controller
        ?showCreditCardButtonText=${true}
        .analyticsCategory=${analyticsCategory}
        .analyticsHandler=${mockAnalytics}
      >
      </donation-form-controller>
    `)) as DonationFormController;
    expect(mockAnalytics.sendEventOptions?.category).to.equal(analyticsCategory);
    expect(mockAnalytics.sendEventOptions?.action).to.equal('Viewed');
  });

  it('sends DonationInfoChanged analytics when donation info changes', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const analyticsCategory = 'FooCategory';
    const controller = (await fixture(html`
      <donation-form-controller
        ?showCreditCardButtonText=${true}
        .analyticsCategory=${analyticsCategory}
        .analyticsHandler=${mockAnalytics}
      >
      </donation-form-controller>
    `)) as DonationFormController;

    const donationForm: DonationForm = controller.querySelector('donation-form') as DonationForm;
    const donationHeader = donationForm.shadowRoot?.querySelector(
      'donation-form-header',
    ) as DonationFormHeader;
    const editDonation = donationHeader?.shadowRoot?.querySelector(
      'donation-form-edit-donation',
    ) as DonationFormEditDonation;
    const monthlyOption = editDonation?.shadowRoot?.querySelector('#donationType-monthly-option');
    const clickEvent = new MouseEvent('click');
    monthlyOption?.dispatchEvent(clickEvent);

    expect(mockAnalytics.sendEventOptions?.category).to.equal(analyticsCategory);
    expect(mockAnalytics.sendEventOptions?.action).to.equal('DonationInfoChanged');
  });

  it('sends ProviderSelected analytics', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const analyticsCategory = 'FooCategory';
    const controller = (await fixture(html`
      <donation-form-controller
        ?showCreditCardButtonText=${true}
        .analyticsCategory=${analyticsCategory}
        .analyticsHandler=${mockAnalytics}
      >
      </donation-form-controller>
    `)) as DonationFormController;

    const donationForm: DonationForm = controller.querySelector('donation-form') as DonationForm;
    const paymentSelector = donationForm.shadowRoot?.querySelector(
      'payment-selector',
    ) as PaymentSelector;

    // on the first payment provider chosen, the previousPaymentProvider is undefined
    const creditCardButton = paymentSelector.shadowRoot?.querySelector(
      '.credit-card-button',
    ) as HTMLButtonElement;
    setTimeout(() => {
      const ccClickEvent = new MouseEvent('click');
      creditCardButton.dispatchEvent(ccClickEvent);
    });
    await oneEvent(donationForm, 'paymentProviderSelected');
    expect(mockAnalytics.sendEventOptions?.action).to.equal('ProviderFirstSelected-CreditCard');

    // on subsequent payment provider choices, the previousPaymentProvider is populated
    const venmoButton = paymentSelector.shadowRoot?.querySelector('.venmo') as HTMLButtonElement;
    setTimeout(() => {
      const venmoClickEvent = new MouseEvent('click');
      venmoButton.dispatchEvent(venmoClickEvent);
    });
    await oneEvent(donationForm, 'paymentProviderSelected');
    expect(mockAnalytics.sendEventOptions?.action).to.equal('ProviderChangedTo-Venmo');
  });

  it('sends PaymentFlowCancelled analytics', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const analyticsCategory = 'FooCategory';
    const controller = (await fixture(html`
      <donation-form-controller
        ?showCreditCardButtonText=${true}
        .analyticsCategory=${analyticsCategory}
        .analyticsHandler=${mockAnalytics}
      >
      </donation-form-controller>
    `)) as DonationFormController;

    const donationForm: DonationForm = controller.querySelector('donation-form') as DonationForm;
    const flowHandlers = new MockPaymentFlowHandlers();
    donationForm.paymentFlowHandlers = flowHandlers;
    await elementUpdated(donationForm);
    await promisedSleep(250);
    flowHandlers.paypalHandler.emitPaymentCancelledEvent();
    expect(mockAnalytics.sendEventOptions?.action).to.equal('PaymentFlowCancelled');
    expect(mockAnalytics.sendEventOptions?.label).to.equal('PayPal');
  });

  it('sends PaymentFlowError analytics', async () => {
    const mockAnalytics = new MockAnalyticsManager();
    const analyticsCategory = 'FooCategory';
    const controller = (await fixture(html`
      <donation-form-controller
        ?showCreditCardButtonText=${true}
        .analyticsCategory=${analyticsCategory}
        .analyticsHandler=${mockAnalytics}
      >
      </donation-form-controller>
    `)) as DonationFormController;

    const donationForm: DonationForm = controller.querySelector('donation-form') as DonationForm;
    const flowHandlers = new MockPaymentFlowHandlers();
    donationForm.paymentFlowHandlers = flowHandlers;
    await elementUpdated(donationForm);
    await promisedSleep(250);
    flowHandlers.paypalHandler.emitPaymentErrorEvent();
    expect(mockAnalytics.sendEventOptions?.action).to.equal('PaymentFlowError');
    expect(mockAnalytics.sendEventOptions?.label).to.equal('PayPal-foo-error');
  });
});
