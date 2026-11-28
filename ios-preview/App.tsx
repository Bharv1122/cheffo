import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { HOME, classifyNavigation } from './navigation';

export default function App() {
  const web = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [failed, setFailed] = useState(false);
  const openExternal = (url: string) => {
    if (classifyNavigation(url) !== 'external') return;
    Alert.alert('Open outside Cheffo Doggo?', 'This link opens another app or website.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open', onPress: () => { void Linking.openURL(url).catch(() => Alert.alert('Unable to open link')); } },
    ]);
  };
  return <SafeAreaProvider><SafeAreaView style={styles.screen}>
    <View style={styles.toolbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={!canGoBack} onPress={() => web.current?.goBack()} style={styles.button}><Text style={{ opacity: canGoBack ? 1 : 0.4 }}>Back</Text></Pressable>
      <Text accessibilityRole="header">Cheffo Doggo · iOS preview</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Reload page" onPress={() => { setFailed(false); web.current?.reload(); }} style={styles.button}><Text>Reload</Text></Pressable>
    </View>
    {failed && <View accessibilityLiveRegion="polite" style={styles.notice}><Text>Couldn't load Cheffo Doggo. Check your connection, then tap Reload. Saved account data has not been cleared.</Text></View>}
    <WebView ref={web} style={styles.web} source={{ uri: HOME }}
      originWhitelist={['https://*', 'mailto:*', 'tel:*']} javaScriptEnabled domStorageEnabled
      incognito={false} sharedCookiesEnabled={false} allowsBackForwardNavigationGestures
      allowsInlineMediaPlayback mediaPlaybackRequiresUserAction
      startInLoadingState renderLoading={() => <ActivityIndicator accessibilityLabel="Loading Cheffo Doggo" style={styles.loading} />}
      onNavigationStateChange={state => setCanGoBack(state.canGoBack)}
      onShouldStartLoadWithRequest={request => {
        const kind = classifyNavigation(request.url);
        if (kind === 'internal') return true;
        if (kind === 'external' && request.isTopFrame !== false) openExternal(request.url);
        return false;
      }}
      onOpenWindow={({ nativeEvent }) => openExternal(nativeEvent.targetUrl)}
      onError={() => setFailed(true)} onHttpError={({ nativeEvent }) => { if (nativeEvent.statusCode >= 500) setFailed(true); }}
      onContentProcessDidTerminate={() => web.current?.reload()}
    />
  </SafeAreaView></SafeAreaProvider>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' }, web: { flex: 1 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#ddd' },
  button: { minWidth: 54, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  notice: { padding: 16, backgroundColor: '#fff4d6' }, loading: { position: 'absolute', alignSelf: 'center', top: 50 },
});
