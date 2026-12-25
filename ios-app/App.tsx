import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import appConfig from './app.json';
import { HOME, classifyNavigation } from './navigation';
import { parseStoreMessage, storeEventScript } from './store';

type Receipt = { signed: string; id: string };
interface Store {
  addListener(name: 'onTransaction', callback: (receipt: Receipt) => void): { remove(): void };
  plans(): Promise<unknown>;
  buy(id: string, account: string): Promise<unknown>;
  transactions(restore: boolean): Promise<unknown>;
  finish(id: string): Promise<void>;
}
const store = requireOptionalNativeModule<Store>('CheffoStore');

export default function App() {
  const web = useRef<WebView>(null);
  const [failed, setFailed] = useState(false);

  const tellPage = useCallback((detail: object) => web.current?.injectJavaScript(storeEventScript(detail)), []);

  useEffect(() => {
    const updates = store?.addListener('onTransaction', receipt => tellPage({ event: 'transaction', value: receipt }));
    return () => updates?.remove();
  }, [tellPage]);

  const onMessage = async ({ nativeEvent }: WebViewMessageEvent) => {
    const message = parseStoreMessage(nativeEvent.data, nativeEvent.url);
    if (!message) return;
    try {
      let value: unknown = null;
      if (message.action === 'manage') await Linking.openURL('https://apps.apple.com/account/subscriptions');
      else if (!store) throw new Error('StoreKit unavailable');
      else if (message.action === 'plans') value = await store.plans();
      else if (message.action === 'buy') value = await store.buy(message.plan, message.account);
      else if (message.action === 'transactions') value = await store.transactions(message.restore === true);
      else await store.finish(message.transaction);
      tellPage({ id: message.id, ok: true, value });
    } catch {
      tellPage({ id: message.id, ok: false });
    }
  };

  const openExternal = (url: string) => {
    if (classifyNavigation(url) !== 'external') return;
    void Linking.openURL(url).catch(() => Alert.alert('Unable to open link'));
  };
  const retry = () => { setFailed(false); web.current?.reload(); };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <WebView
          ref={web} style={styles.web} source={{ uri: HOME }}
          applicationNameForUserAgent={`CheffoDoggoIOS/${appConfig.expo.ios.buildNumber}`}
          originWhitelist={['https://*', 'mailto:*', 'tel:*']} domStorageEnabled
          sharedCookiesEnabled={false} allowsBackForwardNavigationGestures pullToRefreshEnabled
          allowsInlineMediaPlayback mediaPlaybackRequiresUserAction mediaCapturePermissionGrantType="prompt"
          startInLoadingState renderLoading={() => <Splash />}
          onMessage={event => { void onMessage(event); }}
          onShouldStartLoadWithRequest={request => {
            const kind = classifyNavigation(request.url);
            if (kind === 'internal') return true;
            if (kind === 'external' && request.isTopFrame !== false) openExternal(request.url);
            return false;
          }}
          onOpenWindow={({ nativeEvent }) => openExternal(nativeEvent.targetUrl)}
          onError={() => setFailed(true)}
          onHttpError={({ nativeEvent }) => { if (nativeEvent.statusCode >= 500) setFailed(true); }}
          onContentProcessDidTerminate={() => web.current?.reload()}
        />
        {failed && (
          <View style={styles.cover} accessibilityLiveRegion="polite">
            <Image source={require('./assets/store-icon.png')} style={styles.logo} accessible={false} />
            <Text accessibilityRole="header" style={styles.title}>You're offline</Text>
            <Text style={styles.body}>Cheffo Doggo needs a connection. Your dogs and saved recipes are safe in your account.</Text>
            <Pressable accessibilityRole="button" onPress={retry} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Splash() {
  return (
    <View style={styles.cover}>
      <Image source={require('./assets/store-icon.png')} style={styles.logo} accessible={false} />
      <ActivityIndicator accessibilityLabel="Loading Cheffo Doggo" color="#a34c11" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fffbf5' },
  web: { flex: 1, backgroundColor: '#fffbf5' },
  cover: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, backgroundColor: '#fffbf5' },
  logo: { width: 112, height: 112, borderRadius: 24 },
  title: { fontSize: 22, fontWeight: '600', color: '#2b2118' },
  body: { fontSize: 16, lineHeight: 23, textAlign: 'center', color: '#6f6459' },
  button: { minHeight: 48, paddingHorizontal: 28, borderRadius: 16, justifyContent: 'center', backgroundColor: '#a34c11' },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#fff' },
});
