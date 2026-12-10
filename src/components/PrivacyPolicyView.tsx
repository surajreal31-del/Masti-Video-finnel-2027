import React from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Mic,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { LocalizedText as Text } from '../lib/i18n';

interface PrivacyPolicyViewProps {
  topInset: number;
  bottomInset: number;
  officialUrl: string;
  onOpenOfficialUrl: () => void;
  onOpenSupportChat?: () => void;
  onClose: () => void;
}

const SUPPORT_EMAIL = 'mastivideoindiak@gmail.com';
const MASTI_LOGO_URI = '/assets/aistudio/20261203_214446_0d449786.png';

const openExternalLinkSafe = (url: string) => {
  try {
    const nativeBridge =
      typeof window !== 'undefined' ? (window as any).AndroidBridge : undefined;
    if (nativeBridge && typeof nativeBridge.openExternalUrl === 'function') {
      if (nativeBridge.openExternalUrl(url)) return;
    }
  } catch {}
  Linking.openURL(url).catch(() => {
    if (typeof window !== 'undefined') {
      try {
        window.location.href = url;
      } catch {}
    }
  });
};

interface SectionCardProps {
  number: string;
  title: string;
  accent: 'blue' | 'purple';
  icon: React.ReactNode;
  children: React.ReactNode;
}

const PolicySectionCard: React.FC<SectionCardProps> = ({
  number,
  title,
  accent,
  icon,
  children,
}) => {
  const isBlue = accent === 'blue';
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionIconBox}>{icon}</View>
        <View style={styles.sectionTitleWrap}>
          <Text
            style={[
              styles.sectionNumber,
              { color: isBlue ? '#2585f4' : '#a78bfa' },
            ]}
          >
            SECTION {number}
          </Text>
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
      </View>
      <View style={styles.sectionDivider} />
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
};

interface BulletItemProps {
  label?: string;
  text: string;
  dotColor?: string;
}

const BulletItem: React.FC<BulletItemProps> = ({
  label,
  text,
  dotColor = '#38bdf8',
}) => (
  <View style={styles.bulletRow}>
    <View style={[styles.bulletDot, { backgroundColor: dotColor }]} />
    <Text style={styles.bodyText}>
      {label ? <Text style={styles.boldInline}>{label}: </Text> : null}
      {text}
    </Text>
  </View>
);

export const PrivacyPolicyView: React.FC<PrivacyPolicyViewProps> = ({
  topInset,
  bottomInset,
  officialUrl,
  onOpenOfficialUrl,
  onOpenSupportChat,
  onClose,
}) => {
  const handleOpenEmail = () => {
    openExternalLinkSafe(`mailto:${SUPPORT_EMAIL}?subject=Masti%20Video%20Privacy%20Inquiry`);
  };

  return (
    <View style={styles.root}>
      {/* Clean Borderless Header */}
      <View style={[styles.headerWrap, { paddingTop: Math.max(topInset, 14) }]}>
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            accessibilityLabel="Close Privacy Policy"
            style={styles.closeBtn}
          >
            <ArrowLeft size={22} color="#ffffff" />
          </Pressable>
          <View style={styles.headerTitleGroup}>
            <Text style={styles.headerTitle}>Privacy Policy</Text>
            <Text style={styles.headerSubtitle}>Masti Video Trust &amp; Legal</Text>
          </View>
          <View style={styles.headerShieldBadge}>
            <ShieldCheck size={22} color="#ffffff" />
          </View>
        </View>
      </View>

      {/* Smooth Vertically Scrollable Body */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(bottomInset + 48, 72) },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        bounces
      >
        {/* Hero Branding Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.brandRow}>
              <View style={styles.logoFrame}>
                <Image
                  source={{ uri: MASTI_LOGO_URI }}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
              <View style={styles.brandTextWrap}>
                <Text style={styles.brandTitle}>Masti Video</Text>
                <Text style={styles.packageBadgeText}>com.mastivideo.app2</Text>
              </View>
            </View>

            <View style={styles.updatedBadge}>
              <Clock size={12} color="#a78bfa" />
              <Text style={styles.updatedBadgeText}>Updated: Nov 2026</Text>
            </View>
          </View>

          <Text style={styles.heroIntroText}>
            Masti Video (&quot;we&quot;, &quot;our&quot;, &quot;us&quot;) respects your privacy and is committed to protecting your personal information. This Privacy Policy explains how we collect, use, store, and delete data when you use the Masti Video mobile application and web service.
          </Text>

          <TouchableOpacity
            onPress={onOpenOfficialUrl}
            activeOpacity={0.82}
            style={styles.officialLinkBtn}
          >
            <View style={styles.officialLinkIconWrap}>
              <Globe size={22} color="#ffffff" />
            </View>
            <View style={styles.officialLinkTextWrap}>
              <Text style={styles.officialLinkLabel}>Official Privacy Policy Website</Text>
              <Text style={styles.officialLinkUrl} numberOfLines={2}>
                {officialUrl}
              </Text>
            </View>
            <ExternalLink size={17} color="#2585f4" />
          </TouchableOpacity>
        </View>

        {/* 1. Information We Collect */}
        <PolicySectionCard
          number="01"
          title="Information We Collect"
          accent="blue"
          icon={<Database size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            We collect only the information needed to run your Masti Video account, creator profile, and social video experience:
          </Text>
          <BulletItem
            dotColor="#38bdf8"
            label="Account Information"
            text="Email address, phone number (for OTP sign-in), Firebase UID, display name, username/handle, bio, social links, and profile photo."
          />
          <BulletItem
            dotColor="#818cf8"
            label="User-Generated Content"
            text="Short videos, captions, comments, likes, follows, bookmarks, and direct chat messages you create or share."
          />
          <BulletItem
            dotColor="#a855f7"
            label="Support & Safety Records"
            text="Bug reports, support chat messages, and safety reports submitted when flagging objectionable content."
          />
        </PolicySectionCard>

        {/* 2. How We Use Your Information */}
        <PolicySectionCard
          number="02"
          title="How We Use Your Information"
          accent="purple"
          icon={<Sparkles size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            We use your information strictly to operate, protect, and improve Masti Video:
          </Text>
          <BulletItem
            dotColor="#7c3aed"
            label="Account Login & Security"
            text="Authenticate your session via Email or Phone OTP and protect your creator profile."
          />
          <BulletItem
            dotColor="#2585f4"
            label="Feeds & Social Features"
            text="Deliver short-video feeds, creator profiles, comments, likes, follows, and direct chat."
          />
          <BulletItem
            dotColor="#a78bfa"
            label="Moderation & Support"
            text="Process support tickets, enforce safety moderation (block and report), optimize video playback, and display ads."
          />
        </PolicySectionCard>

        {/* 3. Permissions Used */}
        <PolicySectionCard
          number="03"
          title="Permissions Used"
          accent="blue"
          icon={<ShieldCheck size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            Masti Video requests device permissions only when needed for the features you choose to use:
          </Text>
          <View style={styles.permissionGrid}>
            <View style={styles.permissionTile}>
              <View style={styles.permissionIconsPair}>
                <Camera size={18} color="#ffffff" />
                <Mic size={18} color="#ffffff" />
              </View>
              <View style={styles.permissionTextCol}>
                <Text style={styles.permissionTitle}>Camera &amp; Microphone</Text>
                <Text style={styles.permissionDesc}>
                  Used only when you record videos or make audio/video calls.
                </Text>
              </View>
            </View>

            <View style={styles.permissionTile}>
              <View style={styles.permissionIconsPair}>
                <ImageIcon size={18} color="#ffffff" />
              </View>
              <View style={styles.permissionTextCol}>
                <Text style={styles.permissionTitle}>Photos &amp; Videos</Text>
                <Text style={styles.permissionDesc}>
                  Used only when you choose media to upload or save downloaded reels.
                </Text>
              </View>
            </View>

            <View style={styles.permissionTile}>
              <View style={styles.permissionIconsPair}>
                <Bell size={18} color="#ffffff" />
              </View>
              <View style={styles.permissionTextCol}>
                <Text style={styles.permissionTitle}>Notifications</Text>
                <Text style={styles.permissionDesc}>
                  Used for likes, comments, follows, direct messages, and verification updates.
                </Text>
              </View>
            </View>
          </View>
        </PolicySectionCard>

        {/* 4. Videos and Public Content */}
        <PolicySectionCard
          number="04"
          title="Videos and Public Content"
          accent="purple"
          icon={<Film size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            Short videos, captions, audio details, comments, and public profile information (such as your name, username, bio, and avatar) that you publish may be visible to other Masti Video users across feeds, search, and shared links.
          </Text>
          <BulletItem
            dotColor="#7c3aed"
            label="Creator Controls"
            text="You can manage privacy preferences (including activity status and blocked accounts) inside Settings and remove content you uploaded."
          />
        </PolicySectionCard>

        {/* 5. Data Storage and Security */}
        <PolicySectionCard
          number="05"
          title="Data Storage and Security"
          accent="blue"
          icon={<Lock size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            We apply industry-standard safeguards to protect your account data, messages, and media during transmission and storage.
          </Text>
          <BulletItem
            dotColor="#2585f4"
            label="Encrypted Transport"
            text="Data exchanged between the Masti Video app and backend services is protected over HTTPS/TLS encryption."
          />
          <BulletItem
            dotColor="#a78bfa"
            label="Local Device Cache"
            text="Temporary playback cache and preferences stored on your device can be cleared anytime under Settings → Clear Cache."
          />
        </PolicySectionCard>

        {/* 6. Third-Party Services */}
        <PolicySectionCard
          number="06"
          title="Third-Party Services"
          accent="purple"
          icon={<Layers size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            To deliver fast authentication, cloud storage, adaptive video delivery, and advertising, Masti Video integrates trusted third-party infrastructure providers:
          </Text>
          <BulletItem
            dotColor="#7c3aed"
            label="Firebase & Cloud Services"
            text="Used for secure OTP authentication, profile sync, notifications, and real-time data storage."
          />
          <BulletItem
            dotColor="#2585f4"
            label="Google AdMob"
            text="Used on Android builds to deliver and measure ads in compliance with Google Play and AdMob policies."
          />
        </PolicySectionCard>

        {/* 7. Children's Privacy */}
        <PolicySectionCard
          number="07"
          title="Children's Privacy"
          accent="blue"
          icon={<UserCheck size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            Masti Video is intended for general audiences meeting the minimum digital consent age and is not directed to children under 13 (or the applicable age in your jurisdiction). We strictly prohibit child exploitation and do not knowingly collect personal information from children. If you believe a child has submitted personal data, please contact us immediately so we can delete it.
          </Text>
        </PolicySectionCard>

        {/* 8. Advertising and Safety */}
        <PolicySectionCard
          number="08"
          title="Advertising and Safety"
          accent="purple"
          icon={<Megaphone size={22} color="#ffffff" />}
        >
          <BulletItem
            dotColor="#7c3aed"
            label="Advertising"
            text="Android builds may serve ads through Google AdMob in accordance with Google Play policies. AdMob may use advertising identifiers and diagnostic signals to serve and measure ads."
          />
          <BulletItem
            dotColor="#2585f4"
            label="Safety, Reporting & Blocking"
            text="You can report any abusive video, profile, or message and block any user anytime. Blocked accounts are immediately hidden from your feed and chats."
          />
        </PolicySectionCard>

        {/* 9. Account Deletion */}
        <PolicySectionCard
          number="09"
          title="Account Deletion"
          accent="blue"
          icon={<Trash2 size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            You have full control over your account and data lifecycle on Masti Video.
          </Text>
          <View style={styles.calloutGlassBox}>
            <CheckCircle2 size={18} color="#2585f4" />
            <Text style={styles.calloutGlassText}>
              You can permanently delete your account inside <Text style={styles.boldInline}>Settings → Delete Account</Text>. Upon confirmation, your authentication credentials and local session data are removed immediately.
            </Text>
          </View>
        </PolicySectionCard>

        {/* 10. Contact Us */}
        <PolicySectionCard
          number="10"
          title="Contact Us"
          accent="purple"
          icon={<Mail size={22} color="#ffffff" />}
        >
          <Text style={styles.bodyText}>
            For privacy requests, questions, or data removal inquiries, reach out to our team anytime:
          </Text>

          {/* Clickable Email Card */}
          <TouchableOpacity
            onPress={handleOpenEmail}
            activeOpacity={0.82}
            style={styles.contactActionRow}
          >
            <View style={styles.contactActionIcon}>
              <Mail size={21} color="#ffffff" />
            </View>
            <View style={styles.contactActionTextCol}>
              <Text style={styles.contactActionLabel}>Email Support</Text>
              <Text style={styles.contactActionLink}>{SUPPORT_EMAIL}</Text>
            </View>
            <ExternalLink size={16} color="#8e8e93" />
          </TouchableOpacity>

          {/* Clickable Website Card */}
          <TouchableOpacity
            onPress={onOpenOfficialUrl}
            activeOpacity={0.82}
            style={styles.contactActionRow}
          >
            <View style={styles.contactActionIcon}>
              <Globe size={21} color="#ffffff" />
            </View>
            <View style={styles.contactActionTextCol}>
              <Text style={styles.contactActionLabel}>Official Privacy Policy</Text>
              <Text style={styles.contactActionLinkBlue} numberOfLines={2}>
                {officialUrl}
              </Text>
            </View>
            <ExternalLink size={16} color="#2585f4" />
          </TouchableOpacity>

          {/* In-App Support Action */}
          <TouchableOpacity
            onPress={onOpenSupportChat}
            disabled={!onOpenSupportChat}
            activeOpacity={onOpenSupportChat ? 0.82 : 1}
            style={styles.contactActionRow}
          >
            <View style={styles.contactActionIcon}>
              <MessageCircle size={21} color="#ffffff" />
            </View>
            <View style={styles.contactActionTextCol}>
              <Text style={styles.contactActionLabel}>In-App Support</Text>
              <Text style={styles.contactActionMuted}>
                Help &amp; Support → Chat with Support
              </Text>
            </View>
            {onOpenSupportChat ? <ExternalLink size={16} color="#8e8e93" /> : null}
          </TouchableOpacity>
        </PolicySectionCard>

        {/* Bottom Footer Note */}
        <View style={styles.footerWrap}>
          <View style={styles.footerBadge}>
            <Shield size={13} color="#a855f7" />
            <Text style={styles.footerText}>
              Masti Video · Effective November 2026
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    width: '100%',
    height: '100%',
  },
  headerWrap: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  headerShieldBadge: {
    width: 34,
    height: 38,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  headerTitleGroup: {
    flex: 1,
    paddingHorizontal: 8,
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    color: '#8e8e93',
    fontSize: 12.5,
    marginTop: 1,
    fontWeight: '400',
  },
  closeBtn: {
    width: 36,
    height: 38,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
    ...({
      WebkitOverflowScrolling: 'touch',
      scrollBehavior: 'smooth',
      overscrollBehaviorY: 'contain',
    } as any),
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 14,
  },
  heroCard: {
    backgroundColor: '#131317',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoFrame: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 74,
    height: 74,
    flexShrink: 0,
    transform: [{ translateY: 3 }],
  },
  brandTextWrap: {
    justifyContent: 'center',
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  packageBadgeText: {
    color: '#8e8e93',
    fontSize: 11.5,
    marginTop: 2,
  },
  updatedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(63, 29, 122, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
  },
  updatedBadgeText: {
    color: '#e9d5ff',
    fontSize: 11.5,
    fontWeight: '600',
  },
  heroIntroText: {
    color: '#e4e4e7',
    fontSize: 13.75,
    lineHeight: 21.5,
  },
  officialLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  officialLinkIconWrap: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  officialLinkTextWrap: {
    flex: 1,
  },
  officialLinkLabel: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  officialLinkUrl: {
    color: '#2585f4',
    fontSize: 12.5,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionIconBox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitleWrap: {
    flex: 1,
  },
  sectionNumber: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sectionTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 1,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 12,
  },
  sectionBody: {
    gap: 10,
  },
  bodyText: {
    flex: 1,
    color: '#d4d4d8',
    fontSize: 13.75,
    lineHeight: 21.5,
  },
  boldInline: {
    color: '#ffffff',
    fontWeight: '600',
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 8,
  },
  permissionGrid: {
    gap: 10,
    marginTop: 2,
  },
  permissionTile: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 12,
  },
  permissionIconsPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
    minWidth: 32,
  },
  permissionTextCol: {
    flex: 1,
  },
  permissionTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  permissionDesc: {
    color: '#8e8e93',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  calloutGlassBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: 'rgba(37, 133, 244, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(37, 133, 244, 0.22)',
    borderRadius: 12,
    padding: 12,
  },
  calloutGlassText: {
    flex: 1,
    color: '#e2e8f0',
    fontSize: 13.5,
    lineHeight: 20.5,
  },
  contactActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 12,
  },
  contactActionIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactActionTextCol: {
    flex: 1,
  },
  contactActionLabel: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '600',
  },
  contactActionLink: {
    color: '#a78bfa',
    fontSize: 13,
    marginTop: 2,
    fontWeight: '500',
  },
  contactActionLinkBlue: {
    color: '#2585f4',
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: '500',
  },
  contactActionMuted: {
    color: '#8e8e93',
    fontSize: 12.5,
    marginTop: 2,
  },
  footerWrap: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 8,
  },
  footerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  footerText: {
    color: '#8e8e93',
    fontSize: 12,
    fontWeight: '500',
  },
});

export default PrivacyPolicyView;
