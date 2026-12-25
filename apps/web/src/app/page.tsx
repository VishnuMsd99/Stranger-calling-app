import React from 'react';
import Script from 'next/script';
import CareNloveClient from '@/components/CareNloveClient';
import { SeoLandingSections } from '@/components/SeoLandingSections';

const ANDROID_APP_URL =
  process.env.NEXT_PUBLIC_ANDROID_APP_URL ||
  'https://play.google.com/store/apps/details?id=com.webtooliner.webtooliner_mobile';

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'MobileApplication',
      name: 'CareNlove',
      operatingSystem: 'ANDROID',
      applicationCategory: 'SocialNetworkingApplication',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
      downloadUrl: ANDROID_APP_URL,
      url: 'https://carenlove.in',
      description:
        'Free random stranger voice calling and consent-based video conversation app in Malayalam and 22+ Indian languages.',
    },
    {
      '@type': 'WebApplication',
      name: 'CareNlove Web',
      url: 'https://carenlove.in',
      browserRequirements: 'Requires WebRTC-enabled browser',
      applicationCategory: 'CommunicationApplication',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Is random stranger voice calling free on CareNlove?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes! You get free stranger matching and a 15-second free intro preview on every call before per-second billing applies, plus free calling options in the CareNlove Android mobile app.',
          },
        },
        {
          '@type': 'Question',
          name: 'Is my mobile number hidden during CareNlove calls?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Only your anonymous alias and public handle are shown. Your phone number is kept strictly private for OTP verification only.',
          },
        },
      ],
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <Script
        id="carenlove-jsonld"
        type="application/ld+json"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <CareNloveClient seoLanding={<SeoLandingSections />} />
    </>
  );
}
