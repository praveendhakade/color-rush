import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { adEntitlementService } from '@/src/services/AdEntitlementService';
import { GoogleMobileAds } from '@/src/services/GoogleMobileAds';
import { nativeAdvancedAdUnitId } from '@/src/services/AdMobConfig';

/** In-feed AdMob native advanced placement for the home screen. */
export const NativeAdvancedAd = () => {
  const [canShowAds, setCanShowAds] = useState(
    adEntitlementService.canShowAds(),
  );

  useEffect(
    () => adEntitlementService.subscribe((owned) => setCanShowAds(!owned)),
    [],
  );

  if (
    !canShowAds ||
    !GoogleMobileAds ||
    !nativeAdvancedAdUnitId ||
    Platform.OS !== 'android'
  )
    return null;

  return <NativeAdvancedAdContent />;
};

const NativeAdvancedAdContent = () => {
  const Ads = GoogleMobileAds!;
  const { status, nativeAd } = GoogleMobileAds!.useNativeAd({
    adUnitId: nativeAdvancedAdUnitId!,
    requestOptions: { startVideoMuted: true },
  });

  if (status !== 'loaded' || !nativeAd) return null;

  return (
    <Ads.NativeAdView nativeAd={nativeAd} style={styles.card}>
      <View style={styles.adHeader}>
        <Text style={styles.adLabel}>ADVERTISEMENT</Text>
        {nativeAd.icon?.url ? (
          <Ads.NativeAsset assetType={Ads.NativeAssetType.ICON}>
            <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
          </Ads.NativeAsset>
        ) : null}
      </View>
      <Ads.NativeAsset assetType={Ads.NativeAssetType.HEADLINE}>
        <Text style={styles.headline}>{nativeAd.headline}</Text>
      </Ads.NativeAsset>
      {nativeAd.body ? (
        <Ads.NativeAsset assetType={Ads.NativeAssetType.BODY}>
          <Text style={styles.body}>{nativeAd.body}</Text>
        </Ads.NativeAsset>
      ) : null}
      {nativeAd.mediaContent ? (
        <Ads.NativeMediaView style={styles.media} />
      ) : null}
      {nativeAd.callToAction ? (
        <Ads.NativeAsset assetType={Ads.NativeAssetType.CALL_TO_ACTION}>
          <View style={styles.action}>
            <Text style={styles.actionText}>{nativeAd.callToAction}</Text>
          </View>
        </Ads.NativeAsset>
      ) : null}
    </Ads.NativeAdView>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1B1735',
    borderColor: '#393153',
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginTop: 18,
    padding: 14,
  },
  adHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  adLabel: {
    color: '#B8B1CD',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  icon: { borderRadius: 6, height: 34, width: 34 },
  headline: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  body: { color: '#D0CBDF', fontSize: 13, lineHeight: 18 },
  media: { height: 150, width: '100%' },
  action: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#8B5CF6',
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  actionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
