import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { AppColors } from '../config';
import { useTheme } from '../context/ThemeContext';

type MapWebViewExtra = { ref?: React.Ref<WebView<MapWebViewExtra>> };
type MapWebView = WebView<MapWebViewExtra>;

export interface GeocodeResultItem {
  displayName: string;
  shortAddress: string;
  lat: number;
  lon: number;
}

interface AddressMapPickerProps {
  direccion: string;
  onDireccionChange: (newDireccion: string) => void;
  ciudadNombre?: string;
  latitud: string;
  longitud: string;
  onCoordinatesChange: (lat: string, lon: string, source: 'CITY' | 'SEARCH' | 'PIN') => void;
  isVerified: boolean;
  onVerificationChange: (verified: boolean, method: 'SEARCH' | 'PIN' | null) => void;
}

const DEFAULT_LAT = -0.180653;
const DEFAULT_LON = -78.467834;

function parseCoord(val: string, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) && n !== 0 ? n : fallback;
}

function buildCleanShortAddress(
  rawDisplayName: string,
  addressDetails?: Record<string, string>,
  fallbackCity?: string,
): string {
  if (addressDetails) {
    const road =
      addressDetails.road ||
      addressDetails.pedestrian ||
      addressDetails.path ||
      addressDetails.highway ||
      addressDetails.hamlet ||
      '';
    const houseNumber = addressDetails.house_number || '';
    const suburb =
      addressDetails.suburb ||
      addressDetails.neighbourhood ||
      addressDetails.village ||
      addressDetails.town ||
      addressDetails.quarter ||
      '';
    const city =
      addressDetails.city ||
      addressDetails.county ||
      addressDetails.municipality ||
      fallbackCity ||
      '';

    const parts: string[] = [];
    if (road) {
      parts.push(houseNumber ? `${road} ${houseNumber}` : road);
    }
    if (suburb && suburb.toLowerCase() !== road.toLowerCase()) {
      parts.push(suburb);
    }
    if (city && !parts.some((p) => p.toLowerCase().includes(city.toLowerCase()))) {
      parts.push(city);
    }
    if (parts.length > 0) {
      return parts.join(', ').slice(0, 120);
    }
  }

  const segments = rawDisplayName
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/^\d{5,6}$/.test(s) && s.toLowerCase() !== 'ecuador');

  return segments.slice(0, 3).join(', ').slice(0, 120);
}

export default function AddressMapPicker({
  direccion,
  onDireccionChange,
  ciudadNombre = 'Quito',
  latitud,
  longitud,
  onCoordinatesChange,
  isVerified,
  onVerificationChange,
}: AddressMapPickerProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const isNarrow = width < 400;
  const webViewRef = useRef<MapWebView | null>(null);
  const lastCenteredRef = useRef<{ lat: number; lon: number }>({
    lat: parseCoord(latitud, DEFAULT_LAT),
    lon: parseCoord(longitud, DEFAULT_LON),
  });

  const [mapReady, setMapReady] = useState(false);
  const [mapLayer, setMapLayer] = useState<'m' | 'y'>('m');
  const [searching, setSearching] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeResultItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const effectiveLat = parseCoord(latitud, DEFAULT_LAT);
  const effectiveLon = parseCoord(longitud, DEFAULT_LON);

  const initialHtml = useMemo(() => {
    const startLat = DEFAULT_LAT;
    const startLon = DEFAULT_LON;
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #F1EFE9; touch-action: none; }
    .leaflet-container { font-family: sans-serif; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var map = L.map('map', { center: [${startLat}, ${startLon}], zoom: 14, zoomControl: true });
      var currentLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=m&hl=es&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: '&copy; Google Maps'
      }).addTo(map);

      var pinIcon = L.divIcon({
        className: 'habitat-pin',
        html: '<div style="width:32px;height:40px;transform:translate(-16px,-38px);"><svg viewBox="0 0 24 24" width="32" height="32" fill="#dc2626" stroke="#ffffff" stroke-width="2"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg></div>',
        iconSize: [0, 0]
      });

      var marker = L.marker([${startLat}, ${startLon}], { draggable: true, icon: pinIcon }).addTo(map);

      function notifyRN(lat, lng) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'PIN_MOVED', lat: lat, lng: lng }));
        }
      }

      marker.on('dragend', function (e) {
        var pos = e.target.getLatLng();
        notifyRN(pos.lat, pos.lng);
      });

      map.on('click', function (e) {
        marker.setLatLng([e.latlng.lat, e.latlng.lng]);
        notifyRN(e.latlng.lat, e.latlng.lng);
      });

      window.__habitatSetView = function (lat, lng, zoom) {
        marker.setLatLng([lat, lng]);
        map.setView([lat, lng], zoom || 15);
      };

      window.__habitatSetLayer = function (lyrs) {
        if (currentLayer) map.removeLayer(currentLayer);
        currentLayer = L.tileLayer('https://mt1.google.com/vt/lyrs=' + lyrs + '&hl=es&x={x}&y={y}&z={z}', {
          maxZoom: 20,
          attribution: '&copy; Google Maps'
        }).addTo(map);
      };

      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MAP_READY' }));
      }
    })();
  </script>
</body>
</html>`;
  }, []);

  // Sincronizar PIN y vista cuando cambia la ciudad o coordenadas externas
  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    const prev = lastCenteredRef.current;
    if (
      Math.abs(prev.lat - effectiveLat) < 0.00001 &&
      Math.abs(prev.lon - effectiveLon) < 0.00001
    ) {
      return;
    }
    lastCenteredRef.current = { lat: effectiveLat, lon: effectiveLon };
    webViewRef.current.injectJavaScript(
      `window.__habitatSetView && window.__habitatSetView(${effectiveLat}, ${effectiveLon}, 15); true;`,
    );
  }, [effectiveLat, effectiveLon, mapReady]);

  // Cambiar capa Calles / Satélite
  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.__habitatSetLayer && window.__habitatSetLayer('${mapLayer}'); true;`,
    );
  }, [mapLayer, mapReady]);

  const reverseGeocodePin = useCallback(
    async (lat: number, lon: number) => {
      const rLat = Number(lat.toFixed(6));
      const rLon = Number(lon.toFixed(6));
      lastCenteredRef.current = { lat: rLat, lon: rLon };
      onCoordinatesChange(String(rLat), String(rLon), 'PIN');
      onVerificationChange(true, 'PIN');
      setSuggestions([]);
      setReverseLoading(true);

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${rLat}&lon=${rLon}&zoom=18&addressdetails=1&accept-language=es`,
          {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'HabitatEC-Mobile/1.0',
            },
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            display_name?: string;
            address?: Record<string, string>;
          };
          if (data?.display_name) {
            const cleanAddr = buildCleanShortAddress(
              data.display_name,
              data.address,
              ciudadNombre,
            );
            if (cleanAddr.length >= 5) {
              onDireccionChange(cleanAddr);
            }
            setStatusMsg({
              type: 'success',
              text: `PIN fijado: "${cleanAddr || `${rLat}, ${rLon}`}"`,
            });
            return;
          }
        }
        if (direccion.trim().length < 5) {
          onDireccionChange(`Ubicación en ${ciudadNombre} (${rLat}, ${rLon})`.slice(0, 120));
        }
        setStatusMsg({
          type: 'success',
          text: `PIN fijado en coordenadas (${rLat}, ${rLon}).`,
        });
      } catch {
        setStatusMsg({
          type: 'success',
          text: `PIN fijado en (${rLat}, ${rLon}).`,
        });
      } finally {
        setReverseLoading(false);
      }
    },
    [ciudadNombre, direccion, onCoordinatesChange, onDireccionChange, onVerificationChange],
  );

  const handleValidateAddress = async () => {
    const rawQuery = direccion.trim();
    if (rawQuery.length < 4) {
      setStatusMsg({
        type: 'warning',
        text: 'Escribe al menos 4 caracteres para buscar en el mapa o toca directamente el PIN.',
      });
      return;
    }

    setSearching(true);
    setSuggestions([]);
    setStatusMsg(null);

    try {
      const strippedQuery = rawQuery
        .replace(/\bkm\.?\s*\d+(\.\d+)?\b/gi, '')
        .replace(/\b(vía|via)\s+a?\s*/gi, '')
        .replace(/[#]\s*\d+/g, '')
        .trim();

      const queries = [
        ciudadNombre ? `${rawQuery}, ${ciudadNombre}, Ecuador` : `${rawQuery}, Ecuador`,
        rawQuery,
      ];
      if (strippedQuery.length >= 3 && strippedQuery.toLowerCase() !== rawQuery.toLowerCase()) {
        if (ciudadNombre) queries.push(`${strippedQuery}, ${ciudadNombre}, Ecuador`);
        queries.push(`${strippedQuery}, Ecuador`);
      }

      const found: GeocodeResultItem[] = [];
      for (const q of queries) {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=ec&limit=5&accept-language=es&q=${encodeURIComponent(q)}`,
          {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'HabitatEC-Mobile/1.0',
            },
          },
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<{
            display_name: string;
            lat: string;
            lon: string;
            address?: Record<string, string>;
          }>;
          if (Array.isArray(rows) && rows.length > 0) {
            for (const row of rows) {
              found.push({
                displayName: row.display_name,
                shortAddress: buildCleanShortAddress(
                  row.display_name,
                  row.address,
                  ciudadNombre,
                ),
                lat: Number(Number(row.lat).toFixed(6)),
                lon: Number(Number(row.lon).toFixed(6)),
              });
            }
            break;
          }
        }
      }

      if (found.length > 0) {
        const best = found[0];
        setSuggestions(found);
        lastCenteredRef.current = { lat: best.lat, lon: best.lon };
        onCoordinatesChange(String(best.lat), String(best.lon), 'SEARCH');
        onVerificationChange(true, 'SEARCH');
        webViewRef.current?.injectJavaScript(
          `window.__habitatSetView && window.__habitatSetView(${best.lat}, ${best.lon}, 16); true;`,
        );
        setStatusMsg({
          type: 'success',
          text: `Dirección ubicada: "${best.shortAddress}" (${best.lat}, ${best.lon})`,
        });
      } else {
        onVerificationChange(false, null);
        setStatusMsg({
          type: 'warning',
          text: `No se halló "${rawQuery}" en ${ciudadNombre}. Toca o arrastra el PIN rojo en el mapa para fijarla.`,
        });
      }
    } catch {
      setStatusMsg({
        type: 'error',
        text: 'No se pudo consultar el geocodificador. Puedes tocar el mapa para fijar el PIN.',
      });
    } finally {
      setSearching(false);
    }
  };

  function handleSelectSuggestion(item: GeocodeResultItem) {
    onDireccionChange(item.shortAddress);
    lastCenteredRef.current = { lat: item.lat, lon: item.lon };
    onCoordinatesChange(String(item.lat), String(item.lon), 'SEARCH');
    onVerificationChange(true, 'SEARCH');
    setSuggestions([]);
    webViewRef.current?.injectJavaScript(
      `window.__habitatSetView && window.__habitatSetView(${item.lat}, ${item.lon}, 17); true;`,
    );
    setStatusMsg({
      type: 'success',
      text: `Ubicación confirmada: "${item.shortAddress}"`,
    });
  }

  function handleWebViewMessage(event: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        lat?: number;
        lng?: number;
      };
      if (msg.type === 'MAP_READY') {
        setMapReady(true);
        webViewRef.current?.injectJavaScript(
          `window.__habitatSetView && window.__habitatSetView(${effectiveLat}, ${effectiveLon}, 15); true;`,
        );
      } else if (
        msg.type === 'PIN_MOVED' &&
        typeof msg.lat === 'number' &&
        typeof msg.lng === 'number'
      ) {
        void reverseGeocodePin(msg.lat, msg.lng);
      }
    } catch {
      // Ignorar mensajes malformados
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>Dirección Física y Ubicación en Mapa *</Text>
        <View
          style={[
            styles.badge,
            isVerified
              ? { backgroundColor: colors.successBg }
              : { backgroundColor: colors.warningBg },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              isVerified ? { color: colors.success } : { color: colors.warning },
            ]}
          >
            {isVerified ? '✓ Mapa Verificado' : 'Por validar / PIN'}
          </Text>
        </View>
      </View>

      <View style={[styles.searchRow, isNarrow && styles.searchCol]}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={direccion}
          onChangeText={(txt) => {
            onDireccionChange(txt);
            if (isVerified) onVerificationChange(false, null);
          }}
          onEndEditing={() => {
            if (direccion.trim().length >= 5 && !isVerified) {
              void handleValidateAddress();
            }
          }}
          placeholder="Ej. Av. 12 de Octubre o Km 4 vía Mindo"
          maxLength={120}
          placeholderTextColor={colors.textMuted}
        />
        <Pressable
          disabled={searching}
          onPress={() => void handleValidateAddress()}
          style={[styles.validateBtn, searching && { opacity: 0.65 }]}
        >
          {searching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.validateBtnText}>Validar en Mapa</Text>
          )}
        </Pressable>
      </View>

      {suggestions.length > 1 ? (
        <View style={styles.suggestionsBox}>
          <Text style={styles.sugTitle}>Coincidencias encontradas en Ecuador:</Text>
          {suggestions.slice(0, 4).map((item, idx) => (
            <Pressable
              key={`${item.lat}-${item.lon}-${idx}`}
              style={styles.sugItem}
              onPress={() => handleSelectSuggestion(item)}
            >
              <Text style={styles.sugText} numberOfLines={2}>
                📍 {item.shortAddress}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {statusMsg ? (
        <View
          style={[
            styles.msgBox,
            statusMsg.type === 'success'
              ? { backgroundColor: colors.successBg }
              : statusMsg.type === 'error'
                ? { backgroundColor: colors.dangerBg }
                : { backgroundColor: colors.warningBg },
          ]}
        >
          <Text
            style={[
              styles.msgText,
              statusMsg.type === 'success'
                ? { color: colors.success }
                : statusMsg.type === 'error'
                  ? { color: colors.danger }
                  : { color: colors.warning },
            ]}
          >
            {statusMsg.text}
          </Text>
        </View>
      ) : null}

      {/* Mapa interactivo Leaflet + Google Maps Tiles */}
      <View style={styles.mapFrame}>
        <WebView<MapWebViewExtra>
          ref={webViewRef}
          source={{ html: initialHtml }}
          onMessage={handleWebViewMessage}
          javaScriptEnabled
          domStorageEnabled
          nestedScrollEnabled
          originWhitelist={['*']}
          style={styles.webview}
        />
        <Pressable
          style={styles.layerBtn}
          onPress={() => setMapLayer((l) => (l === 'm' ? 'y' : 'm'))}
        >
          <Text style={styles.layerBtnText}>
            {mapLayer === 'm' ? 'Satélite' : 'Calles'}
          </Text>
        </Pressable>
        {reverseLoading ? (
          <View style={styles.loadingPill}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingPillText}>Obteniendo dirección...</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.helpText}>
        Toca el mapa o arrastra el PIN rojo para ajustar la ubicación exacta en {ciudadNombre}.
      </Text>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      marginTop: 12,
      padding: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    headerRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
    },
    label: { fontSize: 12, fontWeight: '700', color: colors.text },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '700' },
    searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    searchCol: { flexDirection: 'column', alignItems: 'stretch' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 10,
      paddingVertical: 9,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    validateBtn: {
      backgroundColor: colors.secondary,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    validateBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
    suggestionsBox: {
      marginTop: 8,
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 8,
    },
    sugTitle: { fontSize: 11, fontWeight: '700', color: colors.textMuted, marginBottom: 4 },
    sugItem: {
      paddingVertical: 6,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    sugText: { fontSize: 12, color: colors.text },
    msgBox: { marginTop: 8, padding: 8, borderRadius: 8 },
    msgText: { fontSize: 11, fontWeight: '600' },
    mapFrame: {
      marginTop: 10,
      height: 230,
      borderRadius: 10,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      position: 'relative',
    },
    webview: { flex: 1, backgroundColor: 'transparent' },
    layerBtn: {
      position: 'absolute',
      top: 10,
      right: 10,
      backgroundColor: colors.surface,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    layerBtnText: { fontSize: 11, fontWeight: '800', color: colors.text },
    loadingPill: {
      position: 'absolute',
      bottom: 10,
      left: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
    },
    loadingPillText: { fontSize: 11, fontWeight: '700', color: colors.text },
    helpText: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  });
