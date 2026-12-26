import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GoogleMobileAds } from '@/src/services/GoogleMobileAds';
import { bannerAdUnitId } from '@/src/services/AdMobConfig';
import { adEntitlementService } from '@/src/services/AdEntitlementService';
import { rewardedAdService } from '@/src/services/RewardedAdService';

/** A single, bottom-anchored adaptive banner for non-gameplay screens. */
export const BannerAd = () => {
  const { width } = useWindowDimensions();
  const [removeAdsOwned, setRemoveAdsOwned] = useState(
    !adEntitlementService.canShowAds(),
  );
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>(
    'loading',
  );
  const [adsReady, setAdsReady] = useState(false);
  const [height, setHeight] = useState(50);
  const [requestAttempt, setRequestAttempt] = useState(0);

  useEffect(() => {
    if (removeAdsOwned) return;
    let mounted = true;
    void rewardedAdService.initializeAds().then((ready) => {
      if (!mounted) return;
      if (ready) {
        setAdsReady(true);
        setStatus('loading');
      } else setStatus('failed');
    });
    return () => {
      mounted = false;
    };
  }, [removeAdsOwned, requestAttempt]);

  useEffect(() => {
    if (removeAdsOwned || status !== 'failed') return;
    const retry = setTimeout(() => {
      setAdsReady(false);
      setStatus('loading');
      setRequestAttempt((attempt) => attempt + 1);
    }, 20000);
    return () => clearTimeout(retry);
  }, [removeAdsOwned, requestAttempt, status]);

  useEffect(
    () => adEntitlementService.subscribe((owned) => setRemoveAdsOwned(owned)),
    [],
  );

  if (
    removeAdsOwned ||
    !GoogleMobileAds ||
    !bannerAdUnitId ||
    Platform.OS !== 'android'
  )
    return null;

  return (
    <View
      accessibilityLabel="Advertisement"
      testID="banner-slot"
      style={[styles.slot, { height: status === 'failed' ? 0 : height }]}
    >
      {status !== 'failed' && adsReady && (
        <GoogleMobileAds.BannerAd
          key={requestAttempt}
          unitId={bannerAdUnitId}
          size={GoogleMobileAds.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          width={width}
          onAdLoaded={({ height: adHeight }) => {
            setHeight(adHeight);
            setStatus('loaded');
          }}
          onAdFailedToLoad={(error) => {
            if (__DEV__) console.warn('Banner ad request failed', error);
            setStatus('failed');
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    backgroundColor: '#100D24',
    borderTopColor: '#393153',
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    overflow: 'hidden',
    width: '100%',
  },
});
