import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  Vibration,
  Platform,
  StatusBar,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

const STORAGE_KEY = '@campus_guard_students_v1';
const LOGS_KEY = '@campus_guard_logs_v1';
const COLLEGE_CODE = 'NIT-RPR-2026'; // Unique institution identifier

// Pre-seeded sample student so you can test immediately
const INITIAL_STUDENTS = [
  {
    id: 'STU2026001',
    name: 'Aarav Sharma',
    department: 'Computer Science & Eng.',
    year: '3rd Year',
    bloodGroup: 'O+',
    status: 'ACTIVE',
    registeredAt: '2026-08-10',
  },
];

// Generate verifiable QR payload
const buildQrPayload = (student) => {
  return JSON.stringify({
    org: COLLEGE_CODE,
    sid: student.id,
    name: student.name,
    dept: student.department,
  });
};

export default function App() {
  const [activeTab, setActiveTab] = useState('scanner'); // 'scanner' | 'register' | 'directory'
  const [students, setStudents] = useState([]);
  const [scanLogs, setScanLogs] = useState([]);

  // Load persisted student database & logs
  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const savedStudents = await AsyncStorage.getItem(STORAGE_KEY);
      const savedLogs = await AsyncStorage.getItem(LOGS_KEY);
      if (savedStudents) {
        setStudents(JSON.parse(savedStudents));
      } else {
        setStudents(INITIAL_STUDENTS);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_STUDENTS));
      }
      if (savedLogs) setScanLogs(JSON.parse(savedLogs));
    } catch (e) {
      console.error('Storage Load Error:', e);
    }
  };

  const saveStudent = async (newStudent) => {
    const exists = students.some(
      (s) => s.id.toLowerCase() === newStudent.id.toLowerCase()
    );
    if (exists) {
      Alert.alert('Duplicate ID', 'A student with this Roll/ID Number already exists.');
      return false;
    }
    const updated = [newStudent, ...students];
    setStudents(updated);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return true;
  };

  const toggleStudentStatus = async (studentId) => {
    const updated = students.map((s) =>
      s.id === studentId
        ? { ...s, status: s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }
        : s
    );
    setStudents(updated);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const logEntryAttempt = async (entry) => {
    const updatedLogs = [entry, ...scanLogs].slice(0, 30);
    setScanLogs(updatedLogs);
    await AsyncStorage.setItem(LOGS_KEY, JSON.stringify(updatedLogs));
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <MaterialCommunityIcons name="shield-check" size={28} color="#38BDF8" />
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.headerTitle}>CampusGuard ID</Text>
            <Text style={styles.headerSubtitle}>INSTITUTION: {COLLEGE_CODE}</Text>
          </View>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{students.length} Enrolled</Text>
        </View>
      </View>

      {/* Main Content Area */}
      <View style={styles.body}>
        {activeTab === 'scanner' && (
          <GuardScannerScreen
            students={students}
            scanLogs={scanLogs}
            onLogEntry={logEntryAttempt}
          />
        )}
        {activeTab === 'register' && (
          <StudentRegistrationScreen onRegister={saveStudent} />
        )}
        {activeTab === 'directory' && (
          <StudentDirectoryScreen
            students={students}
            onToggleStatus={toggleStudentStatus}
          />
        )}
      </View>

      {/* Bottom Navigation Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'scanner' && styles.tabItemActive]}
          onPress={() => setActiveTab('scanner')}
        >
          <Ionicons
            name="qr-code-outline"
            size={22}
            color={activeTab === 'scanner' ? '#38BDF8' : '#94A3B8'}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'scanner' && styles.tabLabelActive,
            ]}
          >
            Guard Scanner
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'register' && styles.tabItemActive]}
          onPress={() => setActiveTab('register')}
        >
          <Ionicons
            name="person-add-outline"
            size={22}
            color={activeTab === 'register' ? '#38BDF8' : '#94A3B8'}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'register' && styles.tabLabelActive,
            ]}
          >
            Register ID
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabItem, activeTab === 'directory' && styles.tabItemActive]}
          onPress={() => setActiveTab('directory')}
        >
          <Ionicons
            name="id-card-outline"
            size={22}
            color={activeTab === 'directory' ? '#38BDF8' : '#94A3B8'}
          />
          <Text
            style={[
              styles.tabLabel,
              activeTab === 'directory' && styles.tabLabelActive,
            ]}
          >
            ID Cards ({students.length})
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/* ============================================================================
   1. SECURITY GUARD SCANNER SCREEN
   ============================================================================ */
function GuardScannerScreen({ students, scanLogs, onLogEntry }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scannedResult, setScannedResult] = useState(null);
  const [torchOn, setTorchOn] = useState(false);

  if (!permission) {
    return (
      <View style={styles.centerBox}>
        <Text style={styles.mutedText}>Initializing camera permissions...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerBox}>
        <Ionicons name="camera-outline" size={54} color="#38BDF8" />
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionSub}>
          Security personnel need camera access to authenticate student ID cards.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.primaryBtnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleBarcodeScanned = ({ data }) => {
    if (scannedResult) return; // Lock scanner while displaying result

    let verification = {
      valid: false,
      reason: 'Unrecognized ID Format / External Card',
      student: null,
      raw: data,
      timestamp: new Date().toLocaleTimeString(),
    };

    try {
      const parsed = JSON.parse(data);

      // Step 1: Verify Institution Signature
      if (parsed.org !== COLLEGE_CODE) {
        verification.reason = `Invalid Institution (${parsed.org || 'Unknown'})`;
      } else {
        // Step 2: Verify Student Record in College Database
        const matchedStudent = students.find(
          (s) => s.id.toLowerCase() === String(parsed.sid).toLowerCase()
        );

        if (!matchedStudent) {
          verification.reason = `ID ${parsed.sid} not found in college registry`;
        } else if (matchedStudent.status !== 'ACTIVE') {
          verification.reason = `ID SUSPENDED — Contact Admin Office`;
          verification.student = matchedStudent;
        } else {
          verification.valid = true;
          verification.reason = 'AUTHENTICATED — ENTRY PERMITTED';
          verification.student = matchedStudent;
        }
      }
    } catch (e) {
      // Fallback: Check if a standard 1D barcode matches a Student ID directly
      const directMatch = students.find(
        (s) => s.id.toLowerCase() === data.trim().toLowerCase()
      );
      if (directMatch && directMatch.status === 'ACTIVE') {
        verification.valid = true;
        verification.reason = 'AUTHENTICATED (BARCODE) — ENTRY PERMITTED';
        verification.student = directMatch;
      }
    }

    Vibration.vibrate(verification.valid ? 100 : [0, 150, 100, 150]);
    setScannedResult(verification);
    onLogEntry({
      id: Date.now().toString(),
      valid: verification.valid,
      name: verification.student ? verification.student.name : 'Unknown / External',
      sid: verification.student ? verification.student.id : data.slice(0, 16),
      reason: verification.reason,
      time: verification.timestamp,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      {/* Camera Viewport */}
      <View style={styles.cameraWrapper}>
        <CameraView
          style={styles.camera}
          facing="back"
          enableTorch={torchOn}
          barcodeScannerSettings={{
            barcodeTypes: ['qr', 'code128', 'code39', 'ean13'],
          }}
          onBarcodeScanned={scannedResult ? undefined : handleBarcodeScanned}
        >
          <View style={styles.overlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.scanHint}>
              Align Student ID QR / Barcode inside frame
            </Text>
          </View>
        </CameraView>

        <TouchableOpacity
          style={styles.torchBtn}
          onPress={() => setTorchOn(!torchOn)}
        >
          <Ionicons
            name={torchOn ? 'flash' : 'flash-off'}
            size={20}
            color="#FFF"
          />
          <Text style={styles.torchText}>{torchOn ? 'Flash ON' : 'Flash OFF'}</Text>
        </TouchableOpacity>
      </View>

      {/* Verification Result Card */}
      {scannedResult && (
        <View
          style={[
            styles.resultCard,
            scannedResult.valid ? styles.resultValid : styles.resultInvalid,
          ]}
        >
          <View style={styles.resultHeader}>
            <Ionicons
              name={scannedResult.valid ? 'checkmark-circle' : 'close-circle'}
              size={36}
              color={scannedResult.valid ? '#10B981' : '#EF4444'}
            />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text
                style={[
                  styles.resultStatus,
                  { color: scannedResult.valid ? '#10B981' : '#EF4444' },
                ]}
              >
                {scannedResult.valid ? 'ACCESS GRANTED' : 'ACCESS DENIED'}
              </Text>
              <Text style={styles.resultReason}>{scannedResult.reason}</Text>
            </View>
          </View>

          {scannedResult.student && (
            <View style={styles.studentDetailsBox}>
              <Text style={styles.detailRow}>
                <Text style={styles.detailLabel}>Name: </Text>
                {scannedResult.student.name}
              </Text>
              <Text style={styles.detailRow}>
                <Text style={styles.detailLabel}>Roll No: </Text>
                {scannedResult.student.id}
              </Text>
              <Text style={styles.detailRow}>
                <Text style={styles.detailLabel}>Dept: </Text>
                {scannedResult.student.department} ({scannedResult.student.year})
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.scanNextBtn}
            onPress={() => setScannedResult(null)}
          >
            <Ionicons name="scan-outline" size={18} color="#0F172A" />
            <Text style={styles.scanNextText}>Scan Next ID Card</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Recent Gate Activity Logs */}
      <Text style={styles.sectionTitle}>Recent Gate Entry Logs</Text>
      {scanLogs.length === 0 ? (
        <Text style={styles.mutedText}>No scans recorded yet today.</Text>
      ) : (
        scanLogs.map((log) => (
          <View key={log.id} style={styles.logItem}>
            <View
              style={[
                styles.logDot,
                { backgroundColor: log.valid ? '#10B981' : '#EF4444' },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.logName}>
                {log.name} ({log.sid})
              </Text>
              <Text style={styles.logReason}>{log.reason}</Text>
            </View>
            <Text style={styles.logTime}>{log.time}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

/* ============================================================================
   2. STUDENT REGISTRATION SCREEN
   ============================================================================ */
function StudentRegistrationScreen({ onRegister }) {
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('1st Year');
  const [bloodGroup, setBloodGroup] = useState('');
  const [createdStudent, setCreatedStudent] = useState(null);

  const handleSubmit = async () => {
    if (!name.trim() || !studentId.trim() || !department.trim()) {
      Alert.alert('Missing Fields', 'Please enter Name, Roll Number, and Department.');
      return;
    }

    const record = {
      id: studentId.trim().toUpperCase(),
      name: name.trim(),
      department: department.trim(),
      year: year.trim() || '1st Year',
      bloodGroup: bloodGroup.trim().toUpperCase() || 'N/A',
      status: 'ACTIVE',
      registeredAt: new Date().toISOString().split('T')[0],
    };

    const success = await onRegister(record);
    if (success) {
      setCreatedStudent(record);
      setName('');
      setStudentId('');
      setDepartment('');
      setBloodGroup('');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Text style={styles.pageHeading}>Student Enrollment</Text>
      <Text style={styles.pageSub}>
        Register student credentials to issue a verifiable digital college ID.
      </Text>

      <View style={styles.formCard}>
        <Text style={styles.inputLabel}>Full Name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g., Priya Verma"
          placeholderTextColor="#64748B"
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.inputLabel}>College Roll / ID Number *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g., STU2026045"
          placeholderTextColor="#64748B"
          autoCapitalize="characters"
          value={studentId}
          onChangeText={setStudentId}
        />

        <Text style={styles.inputLabel}>Department / Branch *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g., Electronics & Communication"
          placeholderTextColor="#64748B"
          value={department}
          onChangeText={setDepartment}
        />

        <View style={styles.rowInputs}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.inputLabel}>Academic Year</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., 2nd Year"
              placeholderTextColor="#64748B"
              value={year}
              onChangeText={setYear}
            />
          </View>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.inputLabel}>Blood Group</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., B+"
              placeholderTextColor="#64748B"
              autoCapitalize="characters"
              value={bloodGroup}
              onChangeText={setBloodGroup}
            />
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit}>
          <Ionicons name="checkmark-done" size={20} color="#0F172A" />
          <Text style={styles.primaryBtnText}>Register & Issue ID Card</Text>
        </TouchableOpacity>
      </View>

      {/* Newly Issued ID Preview */}
      {createdStudent && (
        <View style={styles.issuedCard}>
          <Text style={styles.issuedBadge}>DIGITAL ID GENERATED</Text>
          <Text style={styles.issuedName}>{createdStudent.name}</Text>
          <Text style={styles.issuedMeta}>
            {createdStudent.id} • {createdStudent.department}
          </Text>
          <View style={styles.qrContainer}>
            <QRCode value={buildQrPayload(createdStudent)} size={160} />
          </View>
          <Text style={styles.qrCaption}>
            Scan this QR code with the Guard Scanner tab to test verification.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

/* ============================================================================
   3. ISSUED ID CARDS DIRECTORY (FOR TESTING & ADMIN CONTROL)
   ============================================================================ */
function StudentDirectoryScreen({ students, onToggleStatus }) {
  const [selectedStudent, setSelectedStudent] = useState(null);

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Text style={styles.pageHeading}>Enrolled Students & Digital IDs</Text>
      <Text style={styles.pageSub}>
        Tap any student to display their scannable ID QR code or toggle access.
      </Text>

      {selectedStudent && (
        <View style={styles.issuedCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.issuedBadge}>{COLLEGE_CODE} OFFICIAL ID</Text>
            <TouchableOpacity onPress={() => setSelectedStudent(null)}>
              <Ionicons name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>
          <Text style={styles.issuedName}>{selectedStudent.name}</Text>
          <Text style={styles.issuedMeta}>
            {selectedStudent.id} • {selectedStudent.department} ({selectedStudent.year})
          </Text>
          <View style={styles.qrContainer}>
            <QRCode value={buildQrPayload(selectedStudent)} size={180} />
          </View>
          <Text style={styles.qrCaption}>
            Status: {selectedStudent.status}
          </Text>
        </View>
      )}

      {students.map((student) => (
        <TouchableOpacity
          key={student.id}
          style={styles.directoryCard}
          onPress={() => setSelectedStudent(student)}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.dirName}>{student.name}</Text>
            <Text style={styles.dirSub}>
              {student.id} • {student.department}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => onToggleStatus(student.id)}
            style={[
              styles.statusPill,
              student.status === 'ACTIVE' ? styles.pillActive : styles.pillSuspended,
            ]}
          >
            <Text style={styles.pillText}>{student.status}</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

/* ============================================================================
   STYLES
   ============================================================================ */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  badge: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  badgeText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permissionTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
  },
  permissionSub: {
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  cameraWrapper: {
    height: 300,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: '#334155',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: 190,
    height: 190,
    borderWidth: 2,
    borderColor: '#38BDF8',
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  scanHint: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  torchBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  torchText: {
    color: '#FFF',
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '600',
  },
  resultCard: {
    marginTop: 16,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#1E293B',
    borderWidth: 2,
  },
  resultValid: {
    borderColor: '#10B981',
  },
  resultInvalid: {
    borderColor: '#EF4444',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resultStatus: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  resultReason: {
    color: '#CBD5E1',
    fontSize: 13,
    marginTop: 2,
  },
  studentDetailsBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  detailRow: {
    color: '#F8FAFC',
    fontSize: 14,
    marginBottom: 4,
  },
  detailLabel: {
    color: '#94A3B8',
    fontWeight: '600',
  },
  scanNextBtn: {
    marginTop: 14,
    backgroundColor: '#38BDF8',
    paddingVertical: 11,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanNextText: {
    color: '#0F172A',
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 6,
  },
  sectionTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 22,
    marginBottom: 10,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  logDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  logName: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
  },
  logReason: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  logTime: {
    color: '#64748B',
    fontSize: 11,
  },
  pageHeading: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
  },
  pageSub: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  formCard: {
    backgroundColor: '#1E293B',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#0F172A',
    color: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  rowInputs: {
    flexDirection: 'row',
  },
  primaryBtn: {
    backgroundColor: '#38BDF8',
    paddingVertical: 13,
    borderRadius: 10,
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#0F172A',
    fontWeight: '700',
    fontSize: 15,
    marginLeft: 6,
  },
  issuedCard: {
    marginTop: 18,
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  modalHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  issuedBadge: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  issuedName: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 6,
  },
  issuedMeta: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 2,
  },
  qrContainer: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginVertical: 14,
  },
  qrCaption: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
  },
  directoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  dirName: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  dirSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pillActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  pillSuspended: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  pillText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
  },
  mutedText: {
    color: '#64748B',
    fontSize: 13,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingVertical: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  tabItemActive: {},
  tabLabel: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#38BDF8',
  },
});