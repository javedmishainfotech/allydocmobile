import React, { useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator } from 'react-native-paper';
import Toast from 'react-native-toast-message';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { formatMoney, formatPaymentDate } from '../../utils/paymentFields';
import { buildInvoicePrintHtml } from '../../utils/invoicePrintHtml';
import { toast } from '../../utils/toast';
import { adTokens } from '../../theme/colors';

// Matches web's useInvoiceDownload.js exactly: invoiceNumber, sanitized to just
// alphanumerics/dash/underscore, falling back to the literal "Invoice" when missing - not a
// timestamp, so a re-download of the same invoice produces the same filename on both platforms.
function invoiceFilename(invoice) {
  const sanitized = String(invoice?.invoiceNumber || 'Invoice').replace(/[^a-zA-Z0-9-_]/g, '');
  return `${sanitized || 'Invoice'}.pdf`;
}

// Android's scoped storage has no "just write to this path" API for another app's files, so this
// opens the OS's own folder browser every time Download is tapped - same picker a file manager
// would show, lets the user save wherever they want, and asks again next time (no remembered
// folder). iOS has no equivalent "pick a folder and write" API in the managed SDK at all - the
// share sheet's "Save to Files" option is the OS's own closest analog; Safari's own PDF downloads
// go through the same system sheet.
async function saveToAndroidFolder(sourceUri, filename) {
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) return false;
  const base64 = await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });
  const destUri = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, filename, 'application/pdf');
  await FileSystem.writeAsStringAsync(destUri, base64, { encoding: FileSystem.EncodingType.Base64 });
  return true;
}

// Print.printToFileAsync writes its output under a random UUID filename (not ours) - the share
// sheet shows that actual on-disk name, not whatever `filename` option is passed to
// Sharing.shareAsync (there isn't one), so sharing the raw printToFileAsync uri directly shows
// the wrong name. Copying it to our own filename first (same cache directory) fixes that for
// both the Share action and iOS's share-sheet Download path.
async function copyWithFilename(sourceUri, filename) {
  const destUri = `${FileSystem.cacheDirectory}${filename}`;
  const info = await FileSystem.getInfoAsync(destUri);
  if (info.exists) await FileSystem.deleteAsync(destUri, { idempotent: true });
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  return destUri;
}

const safeText = (value) => (value === null || value === undefined || String(value).trim() === '' ? '—' : String(value));

function statusStyle(status) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'success') return { bg: adTokens.successLight, color: adTokens.successDark, label: 'PAID' };
  if (normalized === 'failure') return { bg: adTokens.dangerLight, color: adTokens.dangerDark, label: 'FAILED' };
  return { bg: adTokens.warningLight, color: adTokens.warningDark, label: 'PENDING' };
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

/**
 * The invoice of a successful payment (`POST /GetPaymentInvoice`). Web renders this into a PDF
 * client-side (hidden DOM + html2pdf.js, browser-only); mobile has no DOM/html2canvas to do that
 * with, so the same data is shown in this sheet, with two separate actions that both build an
 * equivalent HTML document and rasterize it to a real PDF via `expo-print`: "Download" saves the
 * file itself (Android: the OS folder picker, then a direct write - see saveToAndroidFolder;
 * iOS: the share sheet's "Save to Files", its own closest equivalent), and "Share" always opens
 * the native share sheet (`expo-sharing`) to send the PDF to another app.
 */
export default function InvoiceSheet({ invoice, onClose }) {
  const insets = useSafeAreaInsets();
  // Which footer button is mid-action, if any - lets each show its own spinner and disables
  // both while either is running (the PDF only needs generating once at a time).
  const [busyAction, setBusyAction] = useState(null); // 'download' | 'share' | null
  const busy = busyAction != null;

  const handleDownload = async () => {
    setBusyAction('download');
    try {
      const html = buildInvoicePrintHtml(invoice);
      const { uri } = await Print.printToFileAsync({ html });
      const filename = invoiceFilename(invoice);

      if (Platform.OS === 'android') {
        const saved = await saveToAndroidFolder(uri, filename);
        if (saved) {
          toast.success('Invoice saved to your chosen folder.');
          // Delaying lets the toast (rendered by this modal's own local <Toast/>, since RN's
          // Modal opens its own native window) actually be seen before it's torn down with the
          // rest of this screen - same reasoning as the profile-save flows. Long enough to
          // comfortably read the message, not just flash past.
          setTimeout(onClose, 2500);
        } else {
          toast.error('Folder permission is needed to save the invoice.');
        }
        return;
      }

      // iOS: no silent-save API exists in the managed SDK - this is the platform's own
      // equivalent of a download (same system sheet Safari itself uses for a PDF download).
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        const namedUri = await copyWithFilename(uri, filename);
        await Sharing.shareAsync(namedUri, { mimeType: 'application/pdf', dialogTitle: 'Save Invoice PDF', UTI: 'com.adobe.pdf' });
        // expo-sharing resolves once the share sheet is dismissed either way (it doesn't report
        // whether the user actually picked "Save to Files"), so this is the closest signal iOS
        // gives that the download flow is done.
        onClose();
      } else {
        toast.error('Saving files is not available on this device.');
      }
    } catch (err) {
      toast.error('Unable to generate the invoice PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    setBusyAction('share');
    try {
      const html = buildInvoicePrintHtml(invoice);
      const { uri } = await Print.printToFileAsync({ html });
      const namedUri = await copyWithFilename(uri, invoiceFilename(invoice));
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(namedUri, { mimeType: 'application/pdf', dialogTitle: 'Share Invoice PDF', UTI: 'com.adobe.pdf' });
      } else {
        toast.error('Sharing is not available on this device.');
      }
    } catch (err) {
      toast.error('Unable to generate the invoice PDF.');
    } finally {
      setBusyAction(null);
    }
  };

  if (!invoice) return null;

  const status = statusStyle(invoice.status);
  const isSubscription =
    !!invoice.subscriptionPlanName || String(invoice.paymentType || '').toLowerCase().includes('subscription');
  const allowed = invoice.subscriptionAllowedAppointments;
  const used = invoice.subscriptionUsedAppointments;
  const remaining = allowed != null && used != null ? Math.max(Number(allowed) - Number(used), 0) : null;
  const hasCard = !!(invoice.cardType || invoice.cardLast4 || invoice.gatewayTransId);

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Invoice</Text>
            <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
              <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.amountBox}>
              <Text style={styles.amountLabel}>Amount</Text>
              <Text style={styles.amount}>{formatMoney(invoice.amount)}</Text>
            </View>

            <Section title="Invoice">
              <Row label="Invoice No." value={safeText(invoice.invoiceNumber)} />
              <Row label="Payment Date" value={formatPaymentDate(invoice.paymentDate)} />
              <Row label="Payment Type" value={safeText(invoice.paymentType)} />
              <Row label="Transaction No." value={safeText(invoice.transactionNumber)} />
            </Section>

            <Section title="Billed To">
              <Row label="Name" value={safeText(invoice.patientName)} />
              <Row label="Email" value={safeText(invoice.patientEmail)} />
              <Row label="Phone" value={safeText(invoice.patientPhone)} />
            </Section>

            {hasCard ? (
              <Section title="Payment Details">
                <Row label="Card type" value={safeText(invoice.cardType)} />
                <Row label="Card number" value={invoice.cardLast4 ? `•••• •••• •••• ${invoice.cardLast4}` : '—'} />
                <Row label="Cardholder" value={safeText(invoice.cardholderName)} />
                <Row label="Gateway ID" value={safeText(invoice.gatewayTransId)} />
              </Section>
            ) : null}

            {isSubscription ? (
              <Section title="Subscription Details">
                <Row label="Plan" value={safeText(invoice.subscriptionPlanName)} />
                <Row label="Valid From" value={formatPaymentDate(invoice.subscriptionValidFrom)} />
                <Row label="Valid Till" value={formatPaymentDate(invoice.subscriptionValidTill)} />
                <Row label="Allowed Appointments" value={safeText(allowed)} />
                <Row label="Used Appointments" value={safeText(used)} />
                <Row label="Remaining Appointments" value={remaining == null ? '—' : String(remaining)} />
              </Section>
            ) : null}

            <Section title="Invoice Summary">
              <Row
                label="Description"
                value={
                  isSubscription
                    ? `${safeText(invoice.subscriptionPlanName)} - ${safeText(invoice.paymentType)}`
                    : safeText(invoice.paymentType)
                }
              />
              <Row label="Total" value={formatMoney(invoice.amount)} />
            </Section>
          </ScrollView>

          <View style={styles.footerColumn}>
            <Pressable style={styles.closeButtonFull} disabled={busy} onPress={onClose}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
            <View style={styles.footer}>
              <Pressable style={styles.downloadButton} disabled={busy} onPress={handleDownload}>
                {busyAction === 'download' ? (
                  <ActivityIndicator size="small" color={adTokens.white} />
                ) : (
                  <MaterialCommunityIcons name="download-outline" size={18} color={adTokens.white} />
                )}
                <Text style={styles.shareText}>Download</Text>
              </Pressable>
              <Pressable style={styles.shareButton} disabled={busy} onPress={handleShare}>
                {busyAction === 'share' ? (
                  <ActivityIndicator size="small" color={adTokens.primaryDark} />
                ) : (
                  <MaterialCommunityIcons name="share-variant-outline" size={18} color={adTokens.primaryDark} />
                )}
                <Text style={styles.shareOutlineText}>Share</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
      {/* Rendered last (not first) so it paints above the backdrop/sheet - React Native draws
          later JSX siblings on top, and the backdrop's full-screen Pressable was covering this
          when it came first, hiding every toast behind the modal's own content. */}
      <Toast />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.35)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: adTokens.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '90%',
  },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: adTokens.border, alignSelf: 'center', marginBottom: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: adTokens.textPrimary },
  statusPill: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999 },
  statusText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.5 },

  amountBox: { alignItems: 'center', padding: 16, borderRadius: 14, backgroundColor: adTokens.primaryLight, marginBottom: 12 },
  amountLabel: { fontSize: 12, color: adTokens.textSecondary },
  amount: { fontSize: 30, fontWeight: '800', color: adTokens.primaryDark, marginTop: 2 },

  section: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: adTokens.border, marginBottom: 10, gap: 8 },
  sectionTitle: { fontSize: 13.5, fontWeight: '800', color: adTokens.primaryDark },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { fontSize: 12.5, color: adTokens.textSecondary },
  rowValue: { flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: adTokens.textPrimary, textAlign: 'right' },

  footerColumn: { gap: 10, marginTop: 8 },
  closeButtonFull: { paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: adTokens.border, alignItems: 'center' },
  closeText: { fontSize: 14, fontWeight: '700', color: adTokens.textSecondary },
  footer: { flexDirection: 'row', gap: 10 },
  downloadButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: adTokens.primary,
  },
  shareButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: adTokens.primary,
    backgroundColor: adTokens.white,
  },
  shareText: { fontSize: 14, fontWeight: '700', color: adTokens.white },
  shareOutlineText: { fontSize: 14, fontWeight: '700', color: adTokens.primaryDark },
});
