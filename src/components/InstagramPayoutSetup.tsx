import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from '../lib/i18n';

export type PayoutSetupMethod = 'upi' | 'phonepe' | 'bank_transfer' | 'bank';

export interface PayoutSetupData {
  country: string;
  panName: string;
  panNumber: string;
  dateOfBirth: string;
  phoneNumber: string;
  email: string;
  address: string;
  district?: string;
  postOffice: string;
  state: string;
  zipCode: string;
  method: PayoutSetupMethod;
  upiId: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  completedAt: number;
  updatedAt: number;
}

export const EMPTY_PAYOUT_SETUP: PayoutSetupData = {
  country: 'India',
  panName: '',
  panNumber: '',
  dateOfBirth: '',
  phoneNumber: '',
  email: '',
  address: '',
  district: '',
  postOffice: '',
  state: '',
  zipCode: '',
  method: 'upi',
  upiId: '',
  bankName: '',
  accountHolderName: '',
  accountNumber: '',
  ifscCode: '',
  completedAt: 0,
  updatedAt: 0,
};

export const isPayoutSetupComplete = (
  setup: Partial<PayoutSetupData> | null | undefined,
): setup is PayoutSetupData => {
  if (!setup || !setup.completedAt) return false;
  const panOk = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(setup.panNumber || '').trim().toUpperCase());
  const baseOk =
    String(setup.panName || '').trim().length >= 2 &&
    panOk &&
    String(setup.dateOfBirth || '').trim().length >= 8 &&
    String(setup.phoneNumber || '').replace(/\D/g, '').length >= 7 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(setup.email || '').trim()) &&
    String(setup.address || '').trim().length >= 3 &&
    String(setup.postOffice || '').trim().length >= 2 &&
    String(setup.state || '').trim().length >= 2 &&
    String(setup.country || '').trim().length >= 2 &&
    String(setup.zipCode || '').trim().length >= 4;
  if (!baseOk) return false;
  if (setup.method === 'bank' || setup.method === 'bank_transfer') {
    return (
      String(setup.bankName || '').trim().length >= 2 &&
      String(setup.accountHolderName || setup.panName || '').trim().length >= 2 &&
      /^\d{9,18}$/.test(String(setup.accountNumber || '').replace(/\s/g, '')) &&
      /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(setup.ifscCode || '').trim().toUpperCase())
    );
  }
  return /^[\w.-]{2,}@[a-z0-9.-]{2,}$/i.test(String(setup.upiId || '').trim());
};

const COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'United Arab Emirates',
  'Canada',
  'Australia',
  'Singapore',
  'Nepal',
  'Bangladesh',
];

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

const PHONEPE_HANDLES = ['@ybl', '@ibl', '@axl', '@okicici', '@paytm'];

const formatDobInput = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

const isValidDob = (dob: string): { valid: boolean; reason?: string } => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dob.trim());
  if (!match) {
    return { valid: false, reason: 'Enter Date of Birth in DD/MM/YYYY format.' };
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const nowYear = new Date().getFullYear();
  if (year < 1920 || year > nowYear) {
    return { valid: false, reason: 'Enter a valid birth year.' };
  }
  if (month < 1 || month > 12) {
    return { valid: false, reason: 'Enter a valid birth month (01-12).' };
  }
  const testDate = new Date(year, month - 1, day);
  if (
    testDate.getFullYear() !== year ||
    testDate.getMonth() !== month - 1 ||
    testDate.getDate() !== day
  ) {
    return { valid: false, reason: 'Enter a valid calendar date.' };
  }
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() - (month - 1);
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  if (age < 18) {
    return { valid: false, reason: 'You must be at least 18 years old for payouts.' };
  }
  return { valid: true };
};

export const maskPanNumber = (pan: string): string => {
  const clean = pan.trim().toUpperCase();
  if (clean.length !== 10) return clean;
  return `${clean.slice(0, 5)}••••${clean.slice(9)}`;
};

export const maskAccountNumber = (acc: string): string => {
  const clean = acc.replace(/\s/g, '');
  if (clean.length <= 4) return clean;
  return `•••• ${clean.slice(-4)}`;
};

interface InstagramPayoutSetupProps {
  initialData: PayoutSetupData;
  defaultEmail?: string;
  step: 1 | 2 | 3;
  onStepChange: (nextStep: 1 | 2 | 3) => void;
  onSaveComplete: (data: PayoutSetupData) => void | Promise<void>;
}

export default function InstagramPayoutSetup({
  initialData,
  defaultEmail = '',
  step,
  onStepChange,
  onSaveComplete,
}: InstagramPayoutSetupProps) {
  const normalizeMethodProp = (m?: PayoutSetupMethod): PayoutSetupMethod => {
    if (m === 'bank' || m === 'bank_transfer') return 'bank_transfer';
    if (m === 'phonepe') return 'phonepe';
    return 'upi';
  };

  const [form, setForm] = useState<PayoutSetupData>(() => ({
    ...EMPTY_PAYOUT_SETUP,
    ...initialData,
    country: initialData.country || 'India',
    email: initialData.email || defaultEmail || '',
    method: normalizeMethodProp(initialData.method),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pickerType, setPickerType] = useState<'country' | 'state' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  useEffect(() => {
    setForm((prev) => ({
      ...EMPTY_PAYOUT_SETUP,
      ...initialData,
      country: initialData.country || prev.country || 'India',
      email: initialData.email || prev.email || defaultEmail || '',
      method: normalizeMethodProp(initialData.method),
    }));
  }, [initialData, defaultEmail]);

  const updateField = <K extends keyof PayoutSetupData>(
    key: K,
    value: PayoutSetupData[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const applyPhonePeHandle = (handle: string) => {
    const raw = form.upiId.trim().toLowerCase();
    const prefix = (raw.includes('@') ? raw.split('@')[0] : raw) || form.phoneNumber.replace(/\D/g, '').slice(-10) || 'yourname';
    updateField('upiId', `${prefix}${handle}`);
  };

  const validateStep1 = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (form.panName.trim().length < 2) {
      nextErrors.panName = 'Enter your full legal name exactly as printed on your PAN card.';
    }
    const cleanPan = form.panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      nextErrors.panNumber = 'Enter a valid 10-character PAN number (e.g. ABCDE1234F).';
    }
    const dobCheck = isValidDob(form.dateOfBirth);
    if (!dobCheck.valid) {
      nextErrors.dateOfBirth = dobCheck.reason || 'Enter a valid Date of Birth.';
    }
    const phoneDigits = form.phoneNumber.replace(/\D/g, '');
    if (form.country === 'India' ? phoneDigits.length !== 10 : phoneDigits.length < 7 || phoneDigits.length > 15) {
      nextErrors.phoneNumber =
        form.country === 'India'
          ? 'Enter a valid 10-digit mobile number.'
          : 'Enter a valid phone number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.address.trim().length < 4) {
      nextErrors.address = 'Enter your street / residential address.';
    }
    if (form.postOffice.trim().length < 2) {
      nextErrors.postOffice = 'Enter your post office / city name.';
    }
    if (form.state.trim().length < 2) {
      nextErrors.state = 'Select or enter your state.';
    }
    if (form.country.trim().length < 2) {
      nextErrors.country = 'Select your country.';
    }
    const cleanZip = form.zipCode.trim();
    if (form.country === 'India' ? !/^\d{6}$/.test(cleanZip) : cleanZip.length < 4) {
      nextErrors.zipCode =
        form.country === 'India'
          ? 'Enter a valid 6-digit PIN / ZIP code.'
          : 'Enter a valid ZIP / postal code.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const validateStep2 = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (form.method === 'upi' || form.method === 'phonepe') {
      const cleanUpi = form.upiId.trim().toLowerCase();
      if (!/^[\w.-]{2,}@[a-z0-9.-]{2,}$/i.test(cleanUpi)) {
        nextErrors.upiId = 'Enter a valid PhonePe / UPI ID (e.g. 9876543210@ybl).';
      }
      if ((form.accountHolderName || form.panName).trim().length < 2) {
        nextErrors.accountHolderName = 'Enter the account holder name.';
      }
    } else {
      if (form.bankName.trim().length < 2) {
        nextErrors.bankName = 'Enter your bank name (e.g. State Bank of India).';
      }
      if ((form.accountHolderName || form.panName).trim().length < 2) {
        nextErrors.accountHolderName = 'Enter the bank account holder name.';
      }
      const cleanAcc = form.accountNumber.replace(/\s/g, '');
      if (!/^\d{9,18}$/.test(cleanAcc)) {
        nextErrors.accountNumber = 'Enter a valid 9–18 digit bank account number.';
      }
      const cleanIfsc = form.ifscCode.trim().toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
        nextErrors.ifscCode = 'Enter a valid 11-character IFSC code (e.g. SBIN0001234).';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNextStep1 = () => {
    if (!validateStep1()) return;
    if (!form.accountHolderName.trim() && form.panName.trim()) {
      setForm((prev) => ({ ...prev, accountHolderName: prev.panName.trim() }));
    }
    onStepChange(2);
  };

  const handleNextStep2 = () => {
    if (!validateStep2()) return;
    onStepChange(3);
  };

  const handleFinalSave = async () => {
    if (saving) return;
    if (!validateStep1()) {
      onStepChange(1);
      return;
    }
    if (!validateStep2()) {
      onStepChange(2);
      return;
    }
    setSaving(true);
    try {
      const now = Date.now();
      const cleanUpi = form.upiId.trim().toLowerCase();
      const effectiveMethod: PayoutSetupMethod =
        form.method === 'bank' || form.method === 'bank_transfer'
          ? 'bank_transfer'
          : form.method === 'phonepe' || /@(ybl|ibl|axl)$/i.test(cleanUpi)
            ? 'phonepe'
            : 'upi';
      const normalized: PayoutSetupData = {
        ...form,
        method: effectiveMethod,
        country: form.country.trim() || 'India',
        panName: form.panName.trim(),
        panNumber: form.panNumber.trim().toUpperCase(),
        dateOfBirth: form.dateOfBirth.trim(),
        phoneNumber: form.phoneNumber.replace(/\D/g, ''),
        email: form.email.trim().toLowerCase(),
        address: form.address.trim(),
        district: String(form.district || form.postOffice || '').trim(),
        postOffice: form.postOffice.trim(),
        state: form.state.trim(),
        zipCode: form.zipCode.trim(),
        upiId: cleanUpi,
        bankName: form.bankName.trim(),
        accountHolderName: (form.accountHolderName || form.panName).trim(),
        accountNumber: form.accountNumber.replace(/\s/g, ''),
        ifscCode: form.ifscCode.trim().toUpperCase(),
        completedAt: form.completedAt || now,
        updatedAt: now,
      };
      await onSaveComplete(normalized);
    } finally {
      setSaving(false);
    }
  };

  const pickerOptions = useMemo(() => {
    const list = pickerType === 'country' ? COUNTRIES : INDIAN_STATES;
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => item.toLowerCase().includes(q));
  }, [pickerType, pickerSearch]);

  const progressRatio = step === 1 ? 0.34 : step === 2 ? 0.68 : 1;

  return (
    <View style={styles.root}>
      {/* Instagram-style top progress bar */}
      <View style={styles.progressSection}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(progressRatio * 100)}%` },
            ]}
          />
        </View>
        <Text style={styles.stepLabel}>Step {step} of 3</Text>
      </View>

      {step === 1 ? (
        <View style={styles.stepWrap}>
          <Text style={styles.title}>Enter your payout info</Text>
          <Text style={styles.subtitle}>
            Enter your legal name and details exactly as shown on your PAN card. This is required before withdrawing earnings.
          </Text>

          {/* Country */}
          <Text style={styles.groupHeading}>Country &amp; Tax Information (PAN)</Text>

          <Text style={styles.label}>Country</Text>
          <TouchableOpacity
            style={styles.selectBox}
            onPress={() => {
              setPickerSearch('');
              setPickerType('country');
            }}
            activeOpacity={0.75}
          >
            <Text style={styles.selectValue}>{form.country || 'India'}</Text>
            <Ionicons name="chevron-down" size={18} color="#8e8e93" />
          </TouchableOpacity>
          {errors.country ? <Text style={styles.errorText}>{errors.country}</Text> : null}

          <Text style={styles.label}>Original Name (as on PAN Card)</Text>
          <TextInput
            value={form.panName}
            onChangeText={(v) => updateField('panName', v)}
            placeholder="Full legal name printed on PAN card"
            placeholderTextColor="#666"
            autoCapitalize="words"
            style={[styles.input, errors.panName && styles.inputError]}
          />
          {errors.panName ? <Text style={styles.errorText}>{errors.panName}</Text> : null}

          <Text style={styles.label}>Permanent Account Number (PAN)</Text>
          <TextInput
            value={form.panNumber}
            onChangeText={(v) =>
              updateField('panNumber', v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
            }
            placeholder="ABCDE1234F"
            placeholderTextColor="#666"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={10}
            style={[styles.input, errors.panNumber && styles.inputError]}
          />
          {errors.panNumber ? <Text style={styles.errorText}>{errors.panNumber}</Text> : null}

          <Text style={styles.label}>Date of Birth</Text>
          <TextInput
            value={form.dateOfBirth}
            onChangeText={(v) => updateField('dateOfBirth', formatDobInput(v))}
            placeholder="DD/MM/YYYY"
            placeholderTextColor="#666"
            keyboardType="number-pad"
            maxLength={10}
            style={[styles.input, errors.dateOfBirth && styles.inputError]}
          />
          {errors.dateOfBirth ? <Text style={styles.errorText}>{errors.dateOfBirth}</Text> : null}

          {/* Contact Info */}
          <Text style={styles.groupHeading}>Contact Details</Text>

          <Text style={styles.label}>Email address</Text>
          <TextInput
            value={form.email}
            onChangeText={(v) => updateField('email', v)}
            placeholder="you@example.com"
            placeholderTextColor="#666"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, errors.email && styles.inputError]}
          />
          {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

          <Text style={styles.label}>Phone number</Text>
          <View style={[styles.phoneRow, errors.phoneNumber && styles.inputError]}>
            <View style={styles.phonePrefix}>
              <Text style={styles.phonePrefixText}>
                {form.country === 'India' ? '+91' : 'Tel'}
              </Text>
            </View>
            <TextInput
              value={form.phoneNumber}
              onChangeText={(v) =>
                updateField(
                  'phoneNumber',
                  v.replace(/\D/g, '').slice(0, form.country === 'India' ? 10 : 15),
                )
              }
              placeholder={form.country === 'India' ? '10-digit mobile number' : 'Phone number'}
              placeholderTextColor="#666"
              keyboardType="phone-pad"
              style={styles.phoneInput}
            />
          </View>
          {errors.phoneNumber ? <Text style={styles.errorText}>{errors.phoneNumber}</Text> : null}

          {/* Address Info */}
          <Text style={styles.groupHeading}>Address Details</Text>

          <Text style={styles.label}>Primary Address</Text>
          <TextInput
            value={form.address}
            onChangeText={(v) => updateField('address', v)}
            placeholder="House no., street, locality"
            placeholderTextColor="#666"
            autoCapitalize="words"
            style={[styles.input, errors.address && styles.inputError]}
          />
          {errors.address ? <Text style={styles.errorText}>{errors.address}</Text> : null}

          <Text style={styles.label}>District</Text>
          <TextInput
            value={form.district || ''}
            onChangeText={(v) => updateField('district', v)}
            placeholder="District name"
            placeholderTextColor="#666"
            autoCapitalize="words"
            style={styles.input}
          />

          <Text style={styles.label}>Post / City</Text>
          <TextInput
            value={form.postOffice}
            onChangeText={(v) => updateField('postOffice', v)}
            placeholder="Post office, town or city"
            placeholderTextColor="#666"
            autoCapitalize="words"
            style={[styles.input, errors.postOffice && styles.inputError]}
          />
          {errors.postOffice ? <Text style={styles.errorText}>{errors.postOffice}</Text> : null}

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>State</Text>
              {form.country === 'India' ? (
                <TouchableOpacity
                  style={[styles.selectBox, errors.state && styles.inputError]}
                  onPress={() => {
                    setPickerSearch('');
                    setPickerType('state');
                  }}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[styles.selectValue, !form.state && { color: '#666' }]}
                    numberOfLines={1}
                  >
                    {form.state || 'Select state'}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#8e8e93" />
                </TouchableOpacity>
              ) : (
                <TextInput
                  value={form.state}
                  onChangeText={(v) => updateField('state', v)}
                  placeholder="State / Province"
                  placeholderTextColor="#666"
                  style={[styles.input, errors.state && styles.inputError]}
                />
              )}
              {errors.state ? <Text style={styles.errorText}>{errors.state}</Text> : null}
            </View>

            <View style={{ width: 124 }}>
              <Text style={styles.label}>ZIP / PIN code</Text>
              <TextInput
                value={form.zipCode}
                onChangeText={(v) =>
                  updateField(
                    'zipCode',
                    form.country === 'India'
                      ? v.replace(/\D/g, '').slice(0, 6)
                      : v.slice(0, 12),
                  )
                }
                placeholder={form.country === 'India' ? '110001' : 'ZIP code'}
                placeholderTextColor="#666"
                keyboardType={form.country === 'India' ? 'number-pad' : 'default'}
                maxLength={form.country === 'India' ? 6 : 12}
                style={[styles.input, errors.zipCode && styles.inputError]}
              />
              {errors.zipCode ? <Text style={styles.errorText}>{errors.zipCode}</Text> : null}
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleNextStep1}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Next</Text>
          </TouchableOpacity>
        </View>
      ) : step === 2 ? (
        <View style={styles.stepWrap}>
          <Text style={styles.title}>Link your payout method</Text>
          <Text style={styles.subtitle}>
            Choose how you want to receive your money — select either PhonePe / UPI ID or your Bank Account.
          </Text>

          {/* Option 1: PhonePe */}
          <TouchableOpacity
            style={[
              styles.methodCard,
              form.method === 'phonepe' && styles.methodCardActive,
            ]}
            onPress={() => updateField('method', 'phonepe')}
            activeOpacity={0.85}
          >
            <View style={styles.methodCardHeader}>
              <View style={styles.methodIconBox}>
                <Ionicons name="phone-portrait-outline" size={23} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.methodCardTitle}>PhonePe</Text>
                <Text style={styles.methodCardSub}>
                  Instant payout directly to your PhonePe UPI ID (@ybl / @ibl / @axl)
                </Text>
              </View>
              <View style={[styles.radioOuter, form.method === 'phonepe' && styles.radioOuterActive]}>
                {form.method === 'phonepe' ? <View style={styles.radioInner} /> : null}
              </View>
            </View>

            {form.method === 'phonepe' ? (
              <View style={styles.methodExpanded}>
                <Text style={styles.label}>Account Holder Name (PAN Name)</Text>
                <TextInput
                  value={form.accountHolderName || form.panName}
                  onChangeText={(v) => updateField('accountHolderName', v)}
                  placeholder="Enter full name"
                  placeholderTextColor="#666"
                  autoCapitalize="words"
                  style={[styles.input, errors.accountHolderName && styles.inputError]}
                />
                {errors.accountHolderName ? (
                  <Text style={styles.errorText}>{errors.accountHolderName}</Text>
                ) : null}

                <Text style={styles.label}>PhonePe UPI ID</Text>
                <TextInput
                  value={form.upiId}
                  onChangeText={(v) => updateField('upiId', v.toLowerCase())}
                  placeholder="e.g. 9876543210@ybl"
                  placeholderTextColor="#666"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, errors.upiId && styles.inputError]}
                />
                {errors.upiId ? <Text style={styles.errorText}>{errors.upiId}</Text> : null}

                <View style={styles.handleChipsRow}>
                  {['@ybl', '@ibl', '@axl'].map((h) => (
                    <TouchableOpacity
                      key={h}
                      style={styles.handleChip}
                      onPress={() => applyPhonePeHandle(h)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.handleChipText}>{h}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </TouchableOpacity>

          {/* Option 2: UPI ID */}
          <TouchableOpacity
            style={[
              styles.methodCard,
              form.method === 'upi' && styles.methodCardActive,
            ]}
            onPress={() => updateField('method', 'upi')}
            activeOpacity={0.85}
          >
            <View style={styles.methodCardHeader}>
              <View style={styles.methodIconBox}>
                <Ionicons name="flash-outline" size={23} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.methodCardTitle}>UPI ID</Text>
                <Text style={styles.methodCardSub}>
                  Fast payout via Google Pay, Paytm, BHIM or any UPI ID
                </Text>
              </View>
              <View style={[styles.radioOuter, form.method === 'upi' && styles.radioOuterActive]}>
                {form.method === 'upi' ? <View style={styles.radioInner} /> : null}
              </View>
            </View>

            {form.method === 'upi' ? (
              <View style={styles.methodExpanded}>
                <Text style={styles.label}>Account Holder Name (PAN Name)</Text>
                <TextInput
                  value={form.accountHolderName || form.panName}
                  onChangeText={(v) => updateField('accountHolderName', v)}
                  placeholder="Enter full name"
                  placeholderTextColor="#666"
                  autoCapitalize="words"
                  style={[styles.input, errors.accountHolderName && styles.inputError]}
                />
                {errors.accountHolderName ? (
                  <Text style={styles.errorText}>{errors.accountHolderName}</Text>
                ) : null}

                <Text style={styles.label}>UPI ID</Text>
                <TextInput
                  value={form.upiId}
                  onChangeText={(v) => updateField('upiId', v.toLowerCase())}
                  placeholder="e.g. name@okicici or 9876543210@paytm"
                  placeholderTextColor="#666"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, errors.upiId && styles.inputError]}
                />
                {errors.upiId ? <Text style={styles.errorText}>{errors.upiId}</Text> : null}

                <View style={styles.handleChipsRow}>
                  {PHONEPE_HANDLES.map((h) => (
                    <TouchableOpacity
                      key={h}
                      style={styles.handleChip}
                      onPress={() => applyPhonePeHandle(h)}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.handleChipText}>{h}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </TouchableOpacity>

          {/* Option 3: Bank Transfer */}
          <TouchableOpacity
            style={[
              styles.methodCard,
              (form.method === 'bank' || form.method === 'bank_transfer') && styles.methodCardActive,
            ]}
            onPress={() => updateField('method', 'bank_transfer')}
            activeOpacity={0.85}
          >
            <View style={styles.methodCardHeader}>
              <View style={styles.methodIconBox}>
                <Ionicons name="business-outline" size={23} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.methodCardTitle}>Bank Transfer</Text>
                <Text style={styles.methodCardSub}>
                  Manually link your savings or current bank account
                </Text>
              </View>
              <View style={[styles.radioOuter, (form.method === 'bank' || form.method === 'bank_transfer') && styles.radioOuterActive]}>
                {(form.method === 'bank' || form.method === 'bank_transfer') ? <View style={styles.radioInner} /> : null}
              </View>
            </View>

            {(form.method === 'bank' || form.method === 'bank_transfer') ? (
              <View style={styles.methodExpanded}>
                <Text style={styles.label}>Bank Country</Text>
                <View style={styles.readonlyPill}>
                  <Text style={styles.readonlyPillText}>{form.country || 'India'}</Text>
                </View>

                <Text style={styles.label}>Bank Name</Text>
                <TextInput
                  value={form.bankName}
                  onChangeText={(v) => updateField('bankName', v)}
                  placeholder="Example: State Bank of India"
                  placeholderTextColor="#666"
                  autoCapitalize="words"
                  style={[styles.input, errors.bankName && styles.inputError]}
                />
                {errors.bankName ? <Text style={styles.errorText}>{errors.bankName}</Text> : null}

                <Text style={styles.label}>Account Holder Name</Text>
                <TextInput
                  value={form.accountHolderName || form.panName}
                  onChangeText={(v) => updateField('accountHolderName', v)}
                  placeholder="Name as per bank account & PAN"
                  placeholderTextColor="#666"
                  autoCapitalize="words"
                  style={[styles.input, errors.accountHolderName && styles.inputError]}
                />
                {errors.accountHolderName ? (
                  <Text style={styles.errorText}>{errors.accountHolderName}</Text>
                ) : null}

                <Text style={styles.label}>Bank Account Number</Text>
                <TextInput
                  value={form.accountNumber}
                  onChangeText={(v) => updateField('accountNumber', v.replace(/[^\d\s]/g, ''))}
                  placeholder="Enter 9 to 18 digit account number"
                  placeholderTextColor="#666"
                  keyboardType="number-pad"
                  style={[styles.input, errors.accountNumber && styles.inputError]}
                />
                {errors.accountNumber ? (
                  <Text style={styles.errorText}>{errors.accountNumber}</Text>
                ) : null}

                <Text style={styles.label}>IFSC Code</Text>
                <TextInput
                  value={form.ifscCode}
                  onChangeText={(v) =>
                    updateField('ifscCode', v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))
                  }
                  placeholder="Example: SBIN0001234"
                  placeholderTextColor="#666"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={11}
                  style={[styles.input, errors.ifscCode && styles.inputError]}
                />
                {errors.ifscCode ? <Text style={styles.errorText}>{errors.ifscCode}</Text> : null}
              </View>
            ) : null}
          </TouchableOpacity>

          <View style={styles.securityNote}>
            <Ionicons name="lock-closed-outline" size={16} color="#8e8e93" />
            <Text style={styles.securityNoteText}>
              You can change between PhonePe / UPI ID and Bank Account anytime before requesting a payout.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleNextStep2}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Next</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.stepWrap}>
          <Text style={styles.title}>Review your payout setup</Text>
          <Text style={styles.subtitle}>
            Confirm that all PAN, contact, address, and payout account details are correct before withdrawing money.
          </Text>

          {/* Summary Card 1: Personal & PAN */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>Personal &amp; PAN Info</Text>
              <TouchableOpacity onPress={() => onStepChange(1)} hitSlop={8}>
                <Text style={styles.editLink}>Edit</Text>
              </TouchableOpacity>
            </View>
            <SummaryRow label="Name on PAN" value={form.panName} />
            <SummaryRow label="PAN Number" value={form.panNumber.toUpperCase()} />
            <SummaryRow label="Date of Birth" value={form.dateOfBirth} />
            <SummaryRow label="Phone" value={form.country === 'India' ? `+91 ${form.phoneNumber}` : form.phoneNumber} />
            <SummaryRow label="Email" value={form.email} isLast />
          </View>

          {/* Summary Card 2: Address */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>Address</Text>
              <TouchableOpacity onPress={() => onStepChange(1)} hitSlop={8}>
                <Text style={styles.editLink}>Edit</Text>
              </TouchableOpacity>
            </View>
            <SummaryRow label="Address" value={form.address} />
            <SummaryRow label="Post / City" value={form.postOffice} />
            <SummaryRow label="State" value={form.state} />
            <SummaryRow label="Country" value={form.country} />
            <SummaryRow label="ZIP / PIN Code" value={form.zipCode} isLast />
          </View>

          {/* Summary Card 3: Payout Method */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>Payout Account</Text>
              <TouchableOpacity onPress={() => onStepChange(2)} hitSlop={8}>
                <Text style={styles.editLink}>Change</Text>
              </TouchableOpacity>
            </View>
            <SummaryRow
              label="Method"
              value={
                form.method === 'phonepe'
                  ? 'PhonePe'
                  : form.method === 'upi'
                    ? 'UPI ID'
                    : 'Bank Transfer'
              }
            />
            {(form.method === 'upi' || form.method === 'phonepe') ? (
              <>
                <SummaryRow label="Account Holder" value={form.accountHolderName || form.panName} />
                <SummaryRow label={form.method === 'phonepe' ? 'PhonePe UPI ID' : 'UPI ID'} value={form.upiId} isLast />
              </>
            ) : (
              <>
                <SummaryRow label="Bank Name" value={form.bankName} />
                <SummaryRow label="Holder Name" value={form.accountHolderName || form.panName} />
                <SummaryRow label="Account No." value={maskAccountNumber(form.accountNumber)} />
                <SummaryRow label="IFSC Code" value={form.ifscCode.toUpperCase()} isLast />
              </>
            )}
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
            onPress={handleFinalSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>
              {saving ? 'Saving Payout Account…' : 'Save & Continue to Withdraw'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Country / State Picker Modal */}
      <Modal
        visible={pickerType !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerType(null)}
      >
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                {pickerType === 'country' ? 'Select Country' : 'Select State'}
              </Text>
              <Pressable onPress={() => setPickerType(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color="#fff" />
              </Pressable>
            </View>
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder={pickerType === 'country' ? 'Search country…' : 'Search state…'}
              placeholderTextColor="#666"
              style={styles.pickerSearchInput}
            />
            <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
              {pickerOptions.map((option) => {
                const selected =
                  pickerType === 'country'
                    ? form.country === option
                    : form.state === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.pickerRow, selected && styles.pickerRowSelected]}
                    onPress={() => {
                      if (pickerType === 'country') {
                        updateField('country', option);
                        if (option !== form.country) {
                          updateField('state', '');
                        }
                      } else {
                        updateField('state', option);
                      }
                      setPickerType(null);
                    }}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.pickerRowText}>{option}</Text>
                    {selected ? (
                      <Ionicons name="checkmark" size={18} color="#0095f6" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SummaryRow({
  label,
  value,
  isLast = false,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.summaryRow, !isLast && styles.summaryRowBorder]}>
      <Text style={styles.summaryRowLabel}>{label}</Text>
      <Text style={styles.summaryRowValue}>{value || '—'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingTop: 6,
    paddingBottom: 24,
  },
  progressSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#262628',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7c3aed',
    borderRadius: 2,
  },
  stepLabel: {
    color: '#8e8e93',
    fontSize: 12,
    fontWeight: '600',
  },
  stepWrap: {
    paddingBottom: 8,
  },
  title: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  subtitle: {
    color: '#8e8e93',
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 18,
  },
  groupHeading: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 14,
    marginBottom: 8,
  },
  label: {
    color: '#d4d4d8',
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    color: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 6,
  },
  inputError: {
    borderColor: '#ef4444',
  },
  errorText: {
    color: '#f87171',
    fontSize: 12,
    marginBottom: 6,
  },
  selectBox: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  selectValue: {
    color: '#ffffff',
    fontSize: 14,
    flex: 1,
    marginRight: 8,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 6,
  },
  phonePrefix: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  phonePrefixText: {
    color: '#d4d4d8',
    fontSize: 14,
    fontWeight: '600',
  },
  phoneInput: {
    flex: 1,
    color: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  primaryBtn: {
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    marginTop: 20,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  methodCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  methodCardActive: {
    borderColor: 'rgba(124, 58, 237, 0.7)',
  },
  methodCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  methodIconBox: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodCardTitle: {
    color: '#ffffff',
    fontSize: 15.5,
    fontWeight: '600',
  },
  methodCardSub: {
    color: '#8e8e93',
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.6,
    borderColor: '#52525b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: '#7c3aed',
    backgroundColor: '#7c3aed',
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#ffffff',
  },
  methodExpanded: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  handleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
  },
  handleChip: {
    backgroundColor: 'rgba(63, 29, 122, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  handleChipText: {
    color: '#e9d5ff',
    fontSize: 12,
    fontWeight: '600',
  },
  readonlyPill: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 6,
  },
  readonlyPillText: {
    color: '#8e8e93',
    fontSize: 14,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 4,
    marginTop: 2,
  },
  securityNoteText: {
    flex: 1,
    color: '#8e8e93',
    fontSize: 12,
    lineHeight: 17,
  },
  summaryCard: {
    backgroundColor: '#131317',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    marginBottom: 14,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  summaryTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  editLink: {
    color: '#2585f4',
    fontSize: 13.5,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 10,
    gap: 12,
  },
  summaryRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  summaryRowLabel: {
    color: '#8e8e93',
    fontSize: 13,
    width: 112,
  },
  summaryRowValue: {
    flex: 1,
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'right',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: '#131317',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    maxHeight: '75%',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pickerTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '600',
  },
  pickerSearchInput: {
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    color: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  pickerList: {
    maxHeight: 360,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  pickerRowSelected: {
    backgroundColor: 'rgba(124, 58, 237, 0.14)',
    borderRadius: 10,
  },
  pickerRowText: {
    color: '#ffffff',
    fontSize: 15,
  },
});
