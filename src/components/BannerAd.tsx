import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  BannerAd as GoogleBannerAd,
  BannerAdSize,
} from 'react-native-google-mobile-ads';
import { bannerAdUnitId } from '@/src/services/AdMobConfig';
import { adEntitlementService } from '@/src/services/AdEntitlementService';

/** A single, bottom-anchored adaptive banner for non-gameplay screens. */
export const BannerAd = () => {
  const { width } = useWindowDimensions();
  const [removeAdsOwned, setRemoveAdsOwned] = useState(
    !adEntitlementService.canShowAds(),
  );
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>(
    'loading',
  );
  const [height, setHeight] = useState(50);

  useEffect(
    () => adEntitlementService.subscribe((owned) => setRemoveAdsOwned(owned)),
    [],
  );

  if (removeAdsOwned || !bannerAdUnitId || Platform.OS !== 'android')
    return null;

  return (
    <View
      accessibilityLabel="Advertisement"
      testID="banner-slot"
      style={[
        styles.slot,
        { height: status === 'failed' ? 0 : height },
      ]}
    >
      {status !== 'failed' && (
        <GoogleBannerAd
          unitId={bannerAdUnitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          width={width}
          onAdLoaded={({ height: adHeight }) => {
            setHeight(adHeight);
            setStatus('loaded');
          }}
          onAdFailedToLoad={() => setStatus('failed')}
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

