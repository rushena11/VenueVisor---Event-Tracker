import React, { useState, useEffect, useRef } from "react"; 
import axios from "axios";
import BookingPDF, { 
  TIME_SLOTS, 
  AUDIO_ITEMS, 
  VIDEO_ITEMS, 
  LIGHTING_ITEMS, 
  toDateInputValue, 
  computeInclusiveFromSlots, 
  parseInclusiveTime, 
  normalizeKey 
} from "./PDF/BookingPDF";

// import Logo from "../assets/lnu-logo.png"; 
// Using the existing logo path from the project
const Logo = "/assets/LNULogo.png";

const BookingFormModal = ({ isOpen, onClose, venueName, venueKey, selectedDate, existingReservations, onSubmitted, reservationToEdit, onNotify }) => { 
  const isEditing = !!reservationToEdit?.id;
  const classroomOptions = [
    "CTE Building, Room 101",
    "CTE Building, Room 102",
    "CTE Building, Room 103",
    "CTE Building, Room 201",
    "CTE Building, Room 202",
    "Science Building, Room 301",
    "Science Building, Room 302",
    "Science Building, Room 303",
    "Arts Building, Room 105",
    "Arts Building, Room 106",
  ];
  const classroomAvailabilityByRoom = {
    "CTE Building, Room 101": "MTh",
    "CTE Building, Room 102": "MTh",
    "CTE Building, Room 103": "TF",
    "CTE Building, Room 201": "TF",
    "CTE Building, Room 202": "W",
    "Science Building, Room 301": "W",
    "Science Building, Room 302": "Sat",
    "Science Building, Room 303": "Sat",
    "Arts Building, Room 105": "Sun",
    "Arts Building, Room 106": "Sun",
  };
  const laboratoryOptions = [
    "Science Lab 1",
    "Science Lab 2",
    "Science Lab 3",
    "Biology Lab",
    "Chemistry Lab",
    "Physics Lab",
    "Computer Lab A",
    "Computer Lab B",
    "Engineering Lab",
  ];
  const laboratoryAvailabilityByRoom = {
    "Science Lab 1": "MTh",
    "Science Lab 2": "TF",
    "Science Lab 3": "W",
    "Biology Lab": "W",
    "Chemistry Lab": "Sat",
    "Physics Lab": "Sat",
    "Computer Lab A": "Sun",
    "Computer Lab B": "Sun",
    "Engineering Lab": "MTh",
  };

  const initialFormData = { 
    orNumber: "", 
    amount: "", 
    orDate: "", 
    activity: "", 
    dateOfUse: "", 
    requestingParty: "", 
    requestedBy: "",
    cteBuildingRoom: "",
    classroomSpecify: "",
    laboratoryRoomSpecify: "",
    othersVenueSpecify: "",
    preferredWifiName: "",
    inclusiveTime: "", 
    paxCount: "",
  };
  const [formData, setFormData] = useState(initialFormData); 
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [selectedAudio, setSelectedAudio] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState([]);
  const [selectedLighting, setSelectedLighting] = useState([]);
  const [wifiPreference, setWifiPreference] = useState("");
  const [audioDetails, setAudioDetails] = useState({});
  const [videoDetails, setVideoDetails] = useState({});
  const [lightingDetails, setLightingDetails] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const printRef = useRef(null);
  const shouldRenderForm = isGeneratingPdf;
  const listReservations = Array.isArray(existingReservations) ? existingReservations : [];
  const getStoredUserName = () => {
    try {
      const raw = localStorage.getItem("user");
      if (!raw) return "";
      const user = JSON.parse(raw);
      return (user?.name || "").trim();
    } catch {
      return "";
    }
  };
  const isVenueLabelSelected = (label) => {
    const ll = normalizeKey(label);
    const vn = normalizeKey(venueName);
    const vk = normalizeKey(venueKey);
    if (!ll) return false;
    return (vn && (vn.includes(ll) || ll.includes(vn))) || (vk && (vk.includes(ll) || ll.includes(vk)));
  };
  const isCteTrainingHallSelected = () => isVenueLabelSelected("CTE Training Hall");
  const isClassroomSelected = () => isVenueLabelSelected("Classroom");
  const isLaboratoryRoomSelected = () => isVenueLabelSelected("Laboratory Room");
  const isOthersVenueSelected = () => isVenueLabelSelected("Others");
  const getDayGroup = (dateStr) => {
    const normalized = (dateStr || '').trim();
    if (!normalized) return '';
    const parsed = new Date(`${normalized}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return '';
    const day = parsed.getDay();
    if (day === 1 || day === 4) return 'MTh';
    if (day === 2 || day === 5) return 'TF';
    if (day === 3) return 'W';
    if (day === 6) return 'Sat';
    if (day === 0) return 'Sun';
    return '';
  };
  const getClassroomDayGroup = getDayGroup;
  const getLaboratoryDayGroup = getDayGroup;
  const openPrintSection = async () => {
    if (isGeneratingPdf) return;
    const popup = window.open("about:blank", "_blank");
    if (popup) {
      try {
        popup.opener = null;
        popup.document.title = "Preparing PDF…";
        popup.document.body.innerHTML = "<p style='font-family: Arial, sans-serif; padding: 16px;'>Preparing PDF…</p>";
      } catch {}
    }
    setIsGeneratingPdf(true);
    try {
      const setPopupMessage = (text) => {
        if (!popup || popup.closed) return;
        try {
          popup.document.body.innerHTML = `<p style="font-family: Arial, sans-serif; padding: 16px;">${text}</p>`;
        } catch {}
      };
      const openInPopup = (url) => {
        if (popup && !popup.closed) {
          try {
            popup.location.replace(url);
            return;
          } catch {}
          try {
            popup.document.body.innerHTML = `<iframe src="${url}" style="position:fixed; inset:0; width:100%; height:100%; border:0;"></iframe>`;
            return;
          } catch {}
        }
        window.open(url, "_blank");
      };

      const buildTcpdfBlob = async () => {
        if (!formData.activity?.trim()) {
          throw new Error("Please enter the Activity / Event.");
        }
        if (!formData.requestingParty?.trim()) {
          throw new Error("Please enter the Requesting Party.");
        }
        if (isClassroomSelected() && !formData.classroomSpecify?.trim()) {
          throw new Error("Please specify the Classroom.");
        }
        if (isLaboratoryRoomSelected() && !formData.laboratoryRoomSpecify?.trim()) {
          throw new Error("Please specify the Laboratory Room.");
        }
        if (isOthersVenueSelected() && !formData.othersVenueSpecify?.trim()) {
          throw new Error("Please specify the Others venue.");
        }
        if (wifiPreference === "wifi" && !formData.preferredWifiName?.trim()) {
          throw new Error("Please enter the Preferred Wifi Name.");
        }
        const dateOfUse = formData.dateOfUse?.trim() || toDateInputValue(selectedDate);
        if (!dateOfUse) {
          throw new Error("Please select the Date of Use.");
        }
        let start = "";
        let end = "";
        if (selectedSlots.length > 0) {
          const s = computeInclusiveFromSlots(selectedSlots);
          start = s.start;
          end = s.end;
        } else {
          const p = parseInclusiveTime(formData.inclusiveTime);
          start = p.start;
          end = p.end;
        }
        if (!start || !end) {
          throw new Error("Please provide a valid Inclusive Time.");
        }
        const token = localStorage.getItem("token");
        if (!token) {
          throw new Error("You need to be logged in to open the PDF.");
        }
        const payload = {
          activity_event: formData.activity,
          requesting_party: formData.requestingParty,
          requested_by: formData.requestedBy,
          date_of_use: dateOfUse,
          inclusive_time_start: start,
          inclusive_time_end: end,
          pax_count: formData.paxCount?.toString().trim() ? parseInt(formData.paxCount, 10) : null,
          or_number: formData.orNumber,
          amount: formData.amount,
          or_date: formData.orDate,
          venue_name: venueName || "",
          venue_key: venueKey || "",
          wifi_preference: wifiPreference,
          preferred_wifi_name: formData.preferredWifiName?.trim() || "",
          selected_audio: selectedAudio,
          selected_video: selectedVideo,
          selected_lighting: selectedLighting,
          audio_details: audioDetails,
          video_details: videoDetails,
          lighting_details: lightingDetails,
        };
        if (isCteTrainingHallSelected()) {
          payload.cte_building_room = formData.cteBuildingRoom;
        }
        if (isClassroomSelected()) {
          payload.classroom_specify = formData.classroomSpecify;
        }
        if (isLaboratoryRoomSelected()) {
          payload.laboratory_room_specify = formData.laboratoryRoomSpecify;
        }
        if (isOthersVenueSelected()) {
          payload.others_venue_specify = formData.othersVenueSpecify;
        }
        const res = await axios.post("/api/reservations/form-pdf", payload, {
          responseType: "blob",
          headers: { Authorization: `Bearer ${token}` },
        });
        return new Blob([res.data], { type: "application/pdf" });
      };

      setPopupMessage("Preparing PDF…");
      const blob = await buildTcpdfBlob();

      const url = window.URL.createObjectURL(blob);
      openInPopup(url);
      setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      const msg = (e && typeof e.message === "string" && e.message.trim())
        ? e.message.trim()
        : "Failed to open the PDF. Please try again.";
      if (onNotify) onNotify(msg, "error");
      else alert(msg);
      if (popup && !popup.closed) popup.close();
    } finally {
      setIsGeneratingPdf(false);
    }
  };
  
  // Effect to pre-fill date if provided from parent
  useEffect(() => {
    if (!isOpen) return;
    if (reservationToEdit) return;
    const dateStr = toDateInputValue(selectedDate);
    if (dateStr) {
      setFormData(prev => ({ ...prev, dateOfUse: dateStr }));
    }
  }, [selectedDate, isOpen, reservationToEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!reservationToEdit) {
      setFormData(prev => {
        const dateOfUse = toDateInputValue(selectedDate) || prev.dateOfUse || "";
        const requestedBy = getStoredUserName();
        return { ...initialFormData, dateOfUse, requestedBy };
      });
      setSelectedSlots([]);
      setAcknowledged(false);
      setShowForm(false);
      setSelectedAudio([]);
      setSelectedVideo([]);
      setSelectedLighting([]);
      setWifiPreference("");
      setAudioDetails({});
      setVideoDetails({});
      setLightingDetails({});
      return;
    }

    const timeText = reservationToEdit?.inclusive_time_start && reservationToEdit?.inclusive_time_end
      ? `${reservationToEdit.inclusive_time_start} - ${reservationToEdit.inclusive_time_end}`
      : '';

    setFormData({
      orNumber: reservationToEdit?.or_number || "",
      amount: reservationToEdit?.or_amount || "",
      orDate: reservationToEdit?.or_date || "",
      activity: reservationToEdit?.activity_event || "",
      dateOfUse: reservationToEdit?.date_of_use ? toDateInputValue(reservationToEdit.date_of_use) : "",
      requestingParty: reservationToEdit?.requesting_party || "",
      requestedBy: reservationToEdit?.requested_by || reservationToEdit?.user?.name || "",
      cteBuildingRoom: "",
      classroomSpecify: reservationToEdit?.classroom_specify || "",
      laboratoryRoomSpecify: reservationToEdit?.laboratory_room_specify || "",
      othersVenueSpecify: reservationToEdit?.others_venue_specify || "",
      preferredWifiName: reservationToEdit?.preferred_wifi_name || reservationToEdit?.preferred_wifi || "",
      inclusiveTime: timeText,
      paxCount: (reservationToEdit?.pax_count ?? '') + '',
    });
    setSelectedSlots([]);
    setAcknowledged(true);
    setShowForm(false);
    const normalizeWifiPreference = (raw) => {
      const v = normalizeKey(raw);
      if (!v) return "";
      if (v === "wifi" || v === "with wifi") return "wifi";
      if (v === "no wifi") return "no_wifi";
      if (v === "true" || v === "1") return "wifi";
      if (v === "false" || v === "0") return "no_wifi";
      return "";
    };
    setWifiPreference(normalizeWifiPreference(reservationToEdit?.wifi_preference));

    const mk = (qty, remarks) => ({ qty: (qty ?? '') + '', remarks: (remarks ?? '') + '' });
    const a = {
      Amplifier: mk(reservationToEdit?.amplifier_qty, reservationToEdit?.amplifier_remarks || reservationToEdit?.audio_remarks),
      Speaker: mk(reservationToEdit?.speaker_qty, reservationToEdit?.speaker_remarks || reservationToEdit?.audio_remarks),
      Microphone: mk(reservationToEdit?.microphone_qty, reservationToEdit?.microphone_remarks || reservationToEdit?.audio_remarks),
      Others: mk(reservationToEdit?.audio_others_qty, reservationToEdit?.audio_others_remarks || reservationToEdit?.audio_remarks),
    };
    const v = {
      "Video Showing": mk(reservationToEdit?.video_showing_qty, reservationToEdit?.video_showing_remarks || reservationToEdit?.video_remarks),
      "Video Editing": mk(reservationToEdit?.video_editing_qty, reservationToEdit?.video_editing_remarks || reservationToEdit?.video_remarks),
      "Video Coverage": mk(reservationToEdit?.video_coverage_qty, reservationToEdit?.video_coverage_remarks || reservationToEdit?.video_remarks),
      Others: mk(reservationToEdit?.video_others_qty, reservationToEdit?.video_others_remarks || reservationToEdit?.video_remarks),
    };
    const l = {
      "Follow Spot": mk(reservationToEdit?.follow_spot_qty, reservationToEdit?.follow_spot_remarks || reservationToEdit?.lighting_remarks),
      "House Light": mk(reservationToEdit?.house_light_qty, reservationToEdit?.house_light_remarks || reservationToEdit?.lighting_remarks),
      "Electric Fans": mk(reservationToEdit?.electric_fans_qty, reservationToEdit?.electric_fans_remarks || reservationToEdit?.lighting_remarks),
      Others: mk(reservationToEdit?.lighting_others_qty, reservationToEdit?.lighting_others_remarks || reservationToEdit?.lighting_remarks),
    };
    setAudioDetails(a);
    setVideoDetails(v);
    setLightingDetails(l);

    const nonZero = (x) => {
      const n = typeof x === 'string' ? parseInt(x || '0', 10) : Number(x || 0);
      return !Number.isNaN(n) && n > 0;
    };
    setSelectedAudio(["Amplifier","Speaker","Microphone","Others"].filter(k => nonZero(a?.[k]?.qty) || !!a?.[k]?.remarks));
    setSelectedVideo(["Video Showing","Video Editing","Video Coverage","Others"].filter(k => nonZero(v?.[k]?.qty) || !!v?.[k]?.remarks));
    setSelectedLighting(["Follow Spot","House Light","Electric Fans","Others"].filter(k => nonZero(l?.[k]?.qty) || !!l?.[k]?.remarks));
  }, [isOpen, reservationToEdit]);

  const handleChange = (e) => { 
    const { name, value } = e.target;
    if (name === 'paxCount') {
      const v = (value || '').toString().replace(/\D+/g, '');
      setFormData({ ...formData, paxCount: v });
      return;
    }
    setFormData({ ...formData, [name]: value }); 
  }; 
  const toggleSlot = (key) => {
    setSelectedSlots(prev => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter(k => k !== key) : [...prev, key];
      return next;
    });
  };

  const timeToMin = (t) => {
    if (!t || typeof t !== 'string') return NaN;
    const [hh, mm] = t.split(':').map(n => parseInt(n, 10));
    if (Number.isNaN(hh) || Number.isNaN(mm)) return NaN;
    return (hh * 60) + mm;
  };
  const overlaps = (aStart, aEnd, bStart, bEnd) => {
    const as = timeToMin(aStart);
    const ae = timeToMin(aEnd);
    const bs = timeToMin(bStart);
    const be = timeToMin(bEnd);
    if ([as, ae, bs, be].some(Number.isNaN)) return false;
    return as < be && ae > bs;
  };
  const computeUnavailableSlotKeys = (dateStr) => {
    const set = new Set();
    const vKey = (venueKey || '').toString();
    if (!dateStr) return set;

    // For today's date, disable time slots that have already started.
    const now = new Date();
    const todayStr = toDateInputValue(now);
    if (dateStr.trim() === todayStr) {
      const nowMinutes = (now.getHours() * 60) + now.getMinutes();
      TIME_SLOTS.forEach(slot => {
        const slotStartMinutes = timeToMin(slot.start);
        if (!Number.isNaN(slotStartMinutes) && slotStartMinutes <= nowMinutes) {
          set.add(slot.key);
        }
      });
    }

    if (!vKey) return set;

    const normalizedDate = dateStr.trim();
    const relevant = listReservations.filter(r => {
      const rStatus = (r?.status || '').toString().toLowerCase();
      if (!(rStatus === 'approved' || rStatus === 'pending')) return false;
      if (isEditing && r?.id && reservationToEdit?.id && String(r.id) === String(reservationToEdit.id)) return false;
      const rDate = toDateInputValue(r?.date_of_use);
      if (rDate !== normalizedDate) return false;
      return !!r?.[vKey];
    });

    TIME_SLOTS.forEach(slot => {
      const blocked = relevant.some(r =>
        overlaps(r?.inclusive_time_start, r?.inclusive_time_end, slot.start, slot.end)
      );
      if (blocked) set.add(slot.key);
    });

    return set;
  };

  const activeDateStr = (formData.dateOfUse?.trim() || toDateInputValue(selectedDate) || '').trim();
  const unavailableSlotKeys = computeUnavailableSlotKeys(activeDateStr);

  useEffect(() => {
    if (!isOpen) return;
    if (selectedSlots.length === 0) return;
    if (unavailableSlotKeys.size === 0) return;
    setSelectedSlots(prev => prev.filter(k => !unavailableSlotKeys.has(k)));
  }, [isOpen, venueKey, activeDateStr, reservationToEdit?.id, existingReservations]);
  const togglePick = (setFn, prevArr, item) => {
    if (prevArr.includes(item)) {
      setFn(prevArr.filter(i => i !== item));
    } else {
      setFn([...prevArr, item]);
    }
  };
  const toggleAudio = (item) => {
    if (selectedAudio.includes(item)) {
      setSelectedAudio(selectedAudio.filter(i => i !== item));
      setAudioDetails(prev => {
        const next = { ...prev };
        delete next[item];
        return next;
      });
    } else {
      setSelectedAudio([...selectedAudio, item]);
      const defaultQty = (item === "Amplifier" || item === "Speaker" || item === "Microphone" || item === "Others") ? "1" : "0";
      setAudioDetails(prev => ({
        ...prev,
        [item]: prev[item] || { qty: defaultQty, remarks: "" }
      }));
    }
  };
  const updateAudioDetail = (item, field, value) => {
    setAudioDetails(prev => ({
      ...prev,
      [item]: { ...(prev[item] || { qty: "", remarks: "" }), [field]: value }
    }));
  };
  const toggleVideo = (item) => {
    if (selectedVideo.includes(item)) {
      setSelectedVideo(selectedVideo.filter(i => i !== item));
      setVideoDetails(prev => {
        const next = { ...prev };
        delete next[item];
        return next;
      });
    } else {
      setSelectedVideo([...selectedVideo, item]);
      const defaultQty = "1";
      setVideoDetails(prev => ({
        ...prev,
        [item]: prev[item] || { qty: defaultQty, remarks: "" }
      }));
    }
  };
  const updateVideoDetail = (item, field, value) => {
    setVideoDetails(prev => ({
      ...prev,
      [item]: { ...(prev[item] || { qty: "", remarks: "" }), [field]: value }
    }));
  };
  const toggleLighting = (item) => {
    if (selectedLighting.includes(item)) {
      setSelectedLighting(selectedLighting.filter(i => i !== item));
      setLightingDetails(prev => {
        const next = { ...prev };
        delete next[item];
        return next;
      });
    } else {
      setSelectedLighting([...selectedLighting, item]);
      const defaultQty = "1";
      setLightingDetails(prev => ({
        ...prev,
        [item]: prev[item] || { qty: defaultQty, remarks: "" }
      }));
    }
  };
  const updateLightingDetail = (item, field, value) => {
    setLightingDetails(prev => ({
      ...prev,
      [item]: { ...(prev[item] || { qty: "", remarks: "" }), [field]: value }
    }));
  };
  const toggleWifiPreference = (value) => {
    setWifiPreference(prev => {
      const next = prev === value ? "" : value;
      if (next !== "wifi") {
        setFormData(formPrev => ({ ...formPrev, preferredWifiName: "" }));
      }
      return next;
    });
  };
  useEffect(() => {
    const { text } = computeInclusiveFromSlots(selectedSlots);
    if (text) {
      setFormData(prev => ({ ...prev, inclusiveTime: text }));
    }
  }, [selectedSlots]);
  useEffect(() => {
    if (formData.dateOfUse && !formData.inclusiveTime && selectedSlots.length === 0) {
      setFormData(prev => ({ ...prev, inclusiveTime: "08:00 - 17:00" }));
    }
  }, [formData.dateOfUse, formData.inclusiveTime, selectedSlots.length]);
  
  const isVenueSelected = (label) => {
    const ll = normalizeKey(label);
    const vn = normalizeKey(venueName);
    const vk = normalizeKey(venueKey);
    if (!ll) return false;
    return (vn && (vn.includes(ll) || ll.includes(vn))) || (vk && (vk.includes(ll) || ll.includes(vk)));
  };

  const handleSubmit = async () => {
    try {
      if (isSubmitting) return;
      setIsSubmitting(true);
      const token = localStorage.getItem("token");
      if (!token) {
        if (onNotify) onNotify("You need to be logged in to submit.", 'warning');
        return;
      }
      if (!acknowledged) {
        if (onNotify) onNotify("Please acknowledge the reservation form requirement.", 'warning');
        return;
      }
      if (!formData.activity?.trim()) {
        if (onNotify) onNotify("Please enter the Activity / Event.", 'warning');
        return;
      }
      if (!formData.requestingParty?.trim()) {
        if (onNotify) onNotify("Please enter the Requesting Party.", 'warning');
        return;
      }
      if (isClassroomSelected() && !formData.classroomSpecify?.trim()) {
        if (onNotify) onNotify("Please specify the Classroom.", 'warning');
        return;
      }
      if (isLaboratoryRoomSelected() && !formData.laboratoryRoomSpecify?.trim()) {
        if (onNotify) onNotify("Please specify the Laboratory Room.", 'warning');
        return;
      }
      if (isOthersVenueSelected() && !formData.othersVenueSpecify?.trim()) {
        if (onNotify) onNotify("Please specify the Others venue.", 'warning');
        return;
      }
      if (wifiPreference === "wifi" && !formData.preferredWifiName?.trim()) {
        if (onNotify) onNotify("Please enter the Preferred Wifi Name.", 'warning');
        return;
      }
      const dateOfUse = formData.dateOfUse?.trim() || toDateInputValue(selectedDate);
      if (!dateOfUse) {
        if (onNotify) onNotify("Please select the Date of Use.", 'warning');
        return;
      }
      {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const d = new Date(dateOfUse);
        d.setHours(0, 0, 0, 0);
        if (!Number.isNaN(d.getTime()) && d < today) {
          if (onNotify) onNotify("You cannot reserve a past date.", 'warning');
          return;
        }
      }
      if (selectedSlots.length > 0) {
        const unavailable = computeUnavailableSlotKeys(dateOfUse);
        const blocked = selectedSlots.filter(k => unavailable.has(k));
        if (blocked.length > 0) {
          if (onNotify) onNotify("One or more selected time slots are no longer available.", 'warning');
          setSelectedSlots(prev => prev.filter(k => !unavailable.has(k)));
          return;
        }
      }
      let start = "";
      let end = "";
      if (selectedSlots.length > 0) {
        const s = computeInclusiveFromSlots(selectedSlots);
        start = s.start;
        end = s.end;
      } else {
        const p = parseInclusiveTime(formData.inclusiveTime);
        start = p.start;
        end = p.end;
      }
      if (!start || !end) {
        if (onNotify) onNotify("Please provide a valid Inclusive Time.", 'warning');
        return;
      }
      const ensureCategoryId = async () => {
        const cats = await axios.get("/api/categories", {
          headers: { Authorization: `Bearer ${token}` }
        }).then(r => r.data).catch(() => []);
        if (Array.isArray(cats) && cats.length > 0) return cats[0].id;
        const created = await axios.post("/api/categories", { name: "General" }, {
          headers: { Authorization: `Bearer ${token}` }
        }).then(r => r.data);
        return created.id;
      };
      const category_id = await ensureCategoryId();
      const toInt = (v) => {
        const n = parseInt((v ?? '').toString().trim() || '0', 10);
        return Number.isNaN(n) ? 0 : n;
      };
      const avQty = {
        amplifier_qty: toInt(audioDetails["Amplifier"]?.qty),
        speaker_qty: toInt(audioDetails["Speaker"]?.qty),
        microphone_qty: toInt(audioDetails["Microphone"]?.qty),
        video_showing_qty: toInt(videoDetails["Video Showing"]?.qty),
        video_editing_qty: toInt(videoDetails["Video Editing"]?.qty),
        video_coverage_qty: toInt(videoDetails["Video Coverage"]?.qty),
        follow_spot_qty: toInt(lightingDetails["Follow Spot"]?.qty),
        house_light_qty: toInt(lightingDetails["House Light"]?.qty),
        electric_fans_qty: toInt(lightingDetails["Electric Fans"]?.qty),
      };
      const payload = {
        activity_event: formData.activity,
        requesting_party: formData.requestingParty,
        requested_by: formData.requestedBy,
        date_of_use: dateOfUse,
        inclusive_time_start: start,
        inclusive_time_end: end,
        category_id,
        pax_count: formData.paxCount?.toString().trim() ? parseInt(formData.paxCount, 10) : null,
        wifi_preference: wifiPreference,
        amplifier_qty: avQty.amplifier_qty,
        speaker_qty: avQty.speaker_qty,
        microphone_qty: avQty.microphone_qty,
        audio_others_qty: toInt(audioDetails["Others"]?.qty),
        amplifier_remarks: audioDetails["Amplifier"]?.remarks || "",
        speaker_remarks: audioDetails["Speaker"]?.remarks || "",
        microphone_remarks: audioDetails["Microphone"]?.remarks || "",
        audio_others_remarks: audioDetails["Others"]?.remarks || "",
        video_showing_qty: avQty.video_showing_qty,
        video_editing_qty: avQty.video_editing_qty,
        video_coverage_qty: avQty.video_coverage_qty,
        video_others_qty: toInt(videoDetails["Others"]?.qty),
        video_showing_remarks: videoDetails["Video Showing"]?.remarks || "",
        video_editing_remarks: videoDetails["Video Editing"]?.remarks || "",
        video_coverage_remarks: videoDetails["Video Coverage"]?.remarks || "",
        video_others_remarks: videoDetails["Others"]?.remarks || "",
        follow_spot_qty: avQty.follow_spot_qty,
        house_light_qty: avQty.house_light_qty,
        electric_fans_qty: avQty.electric_fans_qty,
        lighting_others_qty: toInt(lightingDetails["Others"]?.qty),
        follow_spot_remarks: lightingDetails["Follow Spot"]?.remarks || "",
        house_light_remarks: lightingDetails["House Light"]?.remarks || "",
        electric_fans_remarks: lightingDetails["Electric Fans"]?.remarks || "",
        lighting_others_remarks: lightingDetails["Others"]?.remarks || "",
      };
      if (venueKey) {
        if (venueKey === "classroom_specify") {
          payload.classroom_specify = formData.classroomSpecify?.trim() || "";
        } else if (venueKey === "laboratory_room_specify") {
          payload.laboratory_room_specify = formData.laboratoryRoomSpecify?.trim() || "";
        } else if (venueKey === "others_venue_specify") {
          payload.others_venue_specify = formData.othersVenueSpecify?.trim() || "";
        } else {
          payload[venueKey] = true;
        }
      }
      const response = isEditing
        ? await axios.put(`/api/reservations/${reservationToEdit.id}`, payload, { headers: { Authorization: `Bearer ${token}` } })
        : await axios.post("/api/reservations", payload, { headers: { Authorization: `Bearer ${token}` } });
      if (onNotify) onNotify(isEditing ? "Reservation updated successfully!" : "Reservation submitted successfully!", 'success');
      if (onSubmitted) {
        const augmented = { ...(response?.data || {}), pax_count: formData.paxCount };
        if (venueKey === "classroom_specify") {
          augmented.classroom_specify = formData.classroomSpecify?.trim() || augmented.classroom_specify;
        } else if (venueKey === "laboratory_room_specify") {
          augmented.laboratory_room_specify = formData.laboratoryRoomSpecify?.trim() || augmented.laboratory_room_specify;
        } else if (venueKey === "others_venue_specify") {
          augmented.others_venue_specify = formData.othersVenueSpecify?.trim() || augmented.others_venue_specify;
        } else if (venueKey && !augmented[venueKey]) {
          augmented[venueKey] = true;
        }
        onSubmitted(augmented);
      }
      if (onClose) {
        onClose();
      }
    } catch (error) {
      console.error("Error submitting reservation", error);
      if (onNotify) onNotify("Failed to submit reservation.", 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return ( 
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 backdrop-blur-md" onClick={onClose}>
      <style>
        {`
          @media print {
            @page {
              margin: 0;
              size: 216mm 330mm;
            }
            html,
            body {
              margin: 0;
              padding: 0;
              width: 216mm;
              height: 330mm;
            }
            body {
              margin: 0;
            }
            body * {
              visibility: hidden;
            }
            #reservation-form-print,
            #reservation-form-print * {
              visibility: visible;
            }
            #reservation-form-print {
              position: fixed;
              left: 0;
              top: 0;
              width: 216mm;
              min-height: 330mm;
            }
          }
        `}
      </style>
      <div className="relative flex min-h-full justify-center px-4 py-6 sm:px-6 lg:px-8">
        {!showForm && (
          <div
            className="relative w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_rgba(15,23,42,0.22)] ring-1 ring-slate-200/80 print:hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="max-h-[92vh] overflow-y-auto">
              <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-8 sm:py-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-[1.05rem] font-bold tracking-[-0.03em] text-slate-900 sm:text-[1.45rem]">Reservation Request</h2>
                    <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                      <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>{selectedDate ? new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : 'Select a date to continue'}</span>
                    </div>
                  </div>
                  <button
                    onClick={onClose}
                    className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Close"
                    title="Close"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="mt-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white px-3 py-2.5 sm:px-3.5 sm:py-3">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-blue-100 bg-white text-blue-600 shadow-sm">
                      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-8h6v8" />
                      </svg>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">Selected Venue</div>
                      <div className="mt-0 text-[1rem] font-bold text-slate-900 sm:text-[1.15rem]">{venueName || 'Venue'}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 sm:text-xs">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5">{venueKey || 'Reservation venue'}</span>
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">Date selected above</span>
                      </div>
                    </div>
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">Date of Use</label>
                        <input
                          type="date"
                          name="dateOfUse"
                          value={formData.dateOfUse}
                          onChange={handleChange}
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.2em] text-slate-600">Inclusive Time</label>
                        <input
                          name="inclusiveTime"
                          value={formData.inclusiveTime}
                          onChange={handleChange}
                          placeholder="e.g. 08:00 - 17:00"
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-6 sm:px-8 sm:py-7">
                <div className="space-y-7">
                  <section>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white shadow-sm">1</div>
                      <div className="text-sm font-extrabold uppercase tracking-[0.18em] text-blue-700">Event Information</div>
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Requested By <span className="text-rose-500">*</span></label>
                        <input
                          name="requestedBy"
                          value={formData.requestedBy}
                          onChange={handleChange}
                          placeholder="e.g. Rushena Cabudsan"
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Activity / Event <span className="text-rose-500">*</span></label>
                        <input
                          name="activity"
                          value={formData.activity}
                          onChange={handleChange}
                          placeholder="e.g. Annual General Assembly"
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Department / Organization</label>
                        <input
                          name="requestingParty"
                          value={formData.requestingParty}
                          onChange={handleChange}
                          placeholder="e.g. College of Arts & Sciences"
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Approximate Number of Participants <span className="text-rose-500">*</span></label>
                        <input
                          name="paxCount"
                          value={formData.paxCount}
                          onChange={handleChange}
                          placeholder="e.g. 120"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          onKeyDown={(event) => {
                            if (['e', 'E', '+', '-', '.'].includes(event.key)) event.preventDefault();
                          }}
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                    </div>

                    {isOthersVenueSelected() && (
                      <div className="mt-4">
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Others (Please Specify)</label>
                        <input
                          name="othersVenueSpecify"
                          value={formData.othersVenueSpecify}
                          onChange={handleChange}
                          placeholder="e.g. LNU Grounds (Main Gate Area)"
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                    )}

                    {isCteTrainingHallSelected() && selectedSlots.length > 0 && (
                      <div className="mt-4">
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">CTE Bldg / Room No.</label>
                        <select
                          name="cteBuildingRoom"
                          value={formData.cteBuildingRoom}
                          onChange={handleChange}
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        >
                          <option value="">-- Select a CTE Room --</option>
                          <option value="CTE Bldg, Room 201">CTE Bldg, Room 201</option>
                          <option value="CTE Bldg, Room 202">CTE Bldg, Room 202</option>
                          <option value="CTE Bldg, Room 203">CTE Bldg, Room 203</option>
                          <option value="CTE Bldg, Room 204">CTE Bldg, Room 204</option>
                          <option value="CTE Bldg, Room 301">CTE Bldg, Room 301</option>
                          <option value="CTE Bldg, Room 302">CTE Bldg, Room 302</option>
                          <option value="CTE Bldg, Room 303">CTE Bldg, Room 303</option>
                          <option value="CTE Bldg, Room 304">CTE Bldg, Room 304</option>
                          <option value="CTE Bldg, Room 305">CTE Bldg, Room 305</option>
                          <option value="CTE Training Hall 2">CTE Training Hall 2</option>
                          <option value="CTE Training Hall 3">CTE Training Hall 3</option>
                          <option value="Other">Other (Please specify below)</option>
                        </select>
                        {formData.cteBuildingRoom === 'Other' && (
                          <input
                            type="text"
                            placeholder="Please specify the CTE room"
                            className="mt-3 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            onChange={(event) => setFormData(prev => ({ ...prev, cteBuildingRoom: event.target.value }))}
                          />
                        )}
                      </div>
                    )}

                  </section>

                  <section>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white shadow-sm">2</div>
                      <div className="text-sm font-extrabold uppercase tracking-[0.18em] text-blue-700">Schedule</div>
                    </div>

                    {isClassroomSelected() && (
                      <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <label className="block text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700">Classroom</label>
                          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-100">
                            {getClassroomDayGroup(activeDateStr) || 'Select a date'}
                          </span>
                        </div>
                        <select
                          name="classroomSpecify"
                          value={formData.classroomSpecify}
                          onChange={handleChange}
                          className="mt-3 w-full rounded-2xl border border-blue-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        >
                          <option value="">Select a Classroom</option>
                          {classroomOptions.map((room) => {
                            const roomGroup = classroomAvailabilityByRoom[room] || '';
                            const selectedGroup = getClassroomDayGroup(activeDateStr);
                            const isVacant = !selectedGroup || selectedGroup === roomGroup;
                            return (
                              <option key={room} value={room} disabled={!!selectedGroup && !isVacant}>
                                {room} {roomGroup ? `- ${roomGroup}${isVacant ? ' (Vacant)' : ' (Unavailable)'}` : ''}
                              </option>
                            );
                          })}
                        </select>
                        <div className="mt-3 rounded-2xl border border-blue-100 bg-white px-4 py-3 text-sm text-slate-600">
                          {formData.classroomSpecify ? (
                            (() => {
                              const roomGroup = classroomAvailabilityByRoom[formData.classroomSpecify] || '';
                              const selectedGroup = getClassroomDayGroup(activeDateStr);
                              const isVacant = !selectedGroup || selectedGroup === roomGroup;
                              return (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-800">Selected room:</span>
                                  <span>{formData.classroomSpecify}</span>
                                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${isVacant ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                    {isVacant ? `Vacant for ${roomGroup || 'this day'}` : `Unavailable for ${selectedGroup || 'this day'}`}
                                  </span>
                                </div>
                              );
                            })()
                          ) : (
                            <span>Pick a room to see whether it is vacant for the selected day group.</span>
                          )}
                        </div>
                      </div>
                    )}

                    {isLaboratoryRoomSelected() && (
                      <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <label className="block text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700">Laboratory Room</label>
                          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                            {getLaboratoryDayGroup(activeDateStr) || 'Select a date'}
                          </span>
                        </div>
                        <select
                          name="laboratoryRoomSpecify"
                          value={formData.laboratoryRoomSpecify}
                          onChange={handleChange}
                          className="mt-3 w-full rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                        >
                          <option value="">Select a Laboratory Room</option>
                          {laboratoryOptions.map((room) => {
                            const roomGroup = laboratoryAvailabilityByRoom[room] || '';
                            const selectedGroup = getLaboratoryDayGroup(activeDateStr);
                            const isVacant = !selectedGroup || selectedGroup === roomGroup;
                            return (
                              <option key={room} value={room} disabled={!!selectedGroup && !isVacant}>
                                {room} {roomGroup ? `- ${roomGroup}${isVacant ? ' (Vacant)' : ' (Unavailable)'}` : ''}
                              </option>
                            );
                          })}
                          <option value="Other">Other (Please specify below)</option>
                        </select>
                        <div className="mt-3 rounded-2xl border border-emerald-100 bg-white px-4 py-3 text-sm text-slate-600">
                          {formData.laboratoryRoomSpecify ? (
                            (() => {
                              const roomGroup = laboratoryAvailabilityByRoom[formData.laboratoryRoomSpecify] || '';
                              const selectedGroup = getLaboratoryDayGroup(activeDateStr);
                              const isVacant = !selectedGroup || selectedGroup === roomGroup;
                              return (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-800">Selected room:</span>
                                  <span>{formData.laboratoryRoomSpecify}</span>
                                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${isVacant ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                    {isVacant ? `Vacant for ${roomGroup || 'this day'}` : `Unavailable for ${selectedGroup || 'this day'}`}
                                  </span>
                                </div>
                              );
                            })()
                          ) : (
                            <span>Pick a room to see whether it is vacant for the selected day group.</span>
                          )}
                        </div>
                      </div>
                    )}

                    {!isClassroomSelected() && !isLaboratoryRoomSelected() && (
                      <div className="mt-4">
                        <label className="mb-3 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Select Time Slot (2-hour windows) <span className="text-rose-500">*</span></label>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                          {TIME_SLOTS.map((slot) => {
                            const isUnavailable = unavailableSlotKeys.has(slot.key);
                            const isSelected = selectedSlots.includes(slot.key);
                            return (
                              <label
                                key={slot.key}
                                className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition ${isUnavailable ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-60' : 'border-slate-300 bg-white hover:border-blue-300 hover:bg-blue-50/60'} ${isSelected ? 'border-blue-400 bg-blue-50 ring-4 ring-blue-100' : ''}`}
                              >
                                <input
                                  className="h-4 w-4 accent-blue-700"
                                  type="checkbox"
                                  disabled={isUnavailable}
                                  checked={isSelected}
                                  onChange={() => !isUnavailable && toggleSlot(slot.key)}
                                />
                                <span className="text-sm font-medium text-slate-700">{slot.label}</span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="mt-3 flex items-start gap-2 text-sm text-slate-500">
                          <svg className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M12 21a9 9 0 100-18 9 9 0 000 18z" />
                          </svg>
                          <span>You may select multiple slots for the same day.</span>
                        </div>
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white shadow-sm">3</div>
                      <div className="text-sm font-extrabold uppercase tracking-[0.18em] text-blue-700">Facilities (Optional)</div>
                    </div>

                    <div className="mt-4 grid gap-4 xl:grid-cols-4">
                      <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-4">
                        <div className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.14em] text-rose-600">
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10v4a1 1 0 001 1h3l5 4V5l-5 4H6a1 1 0 00-1 1z" />
                          </svg>
                          <span>Audio System</span>
                        </div>
                        <div className="space-y-3">
                          {AUDIO_ITEMS.map((item) => (
                            <div key={item} className="space-y-2">
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  className="h-4 w-4 accent-rose-600"
                                  type="checkbox"
                                  checked={selectedAudio.includes(item)}
                                  onChange={() => toggleAudio(item)}
                                />
                                <span>{item}</span>
                              </label>
                              {selectedAudio.includes(item) && (
                                <div className="grid grid-cols-[72px_minmax(0,140px)] gap-2 pl-6">
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-rose-500 focus:ring-4 focus:ring-rose-100"
                                    type="number"
                                    placeholder="Qty"
                                    value={(audioDetails[item]?.qty) || ''}
                                    onChange={(event) => updateAudioDetail(item, 'qty', event.target.value)}
                                  />
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-rose-500 focus:ring-4 focus:ring-rose-100"
                                    type="text"
                                    placeholder="Remarks"
                                    value={(audioDetails[item]?.remarks) || ''}
                                    onChange={(event) => updateAudioDetail(item, 'remarks', event.target.value)}
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                        <div className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.14em] text-blue-600">
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h11a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 8l5-3v14l-5-3" />
                          </svg>
                          <span>Video System</span>
                        </div>
                        <div className="space-y-3">
                          {VIDEO_ITEMS.map((item) => (
                            <div key={item} className="space-y-2">
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  className="h-4 w-4 accent-blue-600"
                                  type="checkbox"
                                  checked={selectedVideo.includes(item)}
                                  onChange={() => toggleVideo(item)}
                                />
                                <span>{item}</span>
                              </label>
                              {selectedVideo.includes(item) && (
                                <div className="grid grid-cols-[72px_minmax(0,140px)] gap-2 pl-6">
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                    type="number"
                                    placeholder="Qty"
                                    value={(videoDetails[item]?.qty) || ''}
                                    onChange={(event) => updateVideoDetail(item, 'qty', event.target.value)}
                                  />
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                    type="text"
                                    placeholder="Remarks"
                                    value={(videoDetails[item]?.remarks) || ''}
                                    onChange={(event) => updateVideoDetail(item, 'remarks', event.target.value)}
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
                        <div className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.14em] text-amber-600">
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3a6 6 0 00-6 6c0 2.2 1.2 3.7 2.2 4.7.5.5.8 1 .8 1.6V17h6v-1.7c0-.6.3-1.1.8-1.6 1-1 2.2-2.5 2.2-4.7a6 6 0 00-6-6z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 21h6" />
                          </svg>
                          <span>Lighting System</span>
                        </div>
                        <div className="space-y-3">
                          {LIGHTING_ITEMS.map((item) => (
                            <div key={item} className="space-y-2">
                              <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  className="h-4 w-4 accent-amber-600"
                                  type="checkbox"
                                  checked={selectedLighting.includes(item)}
                                  onChange={() => toggleLighting(item)}
                                />
                                <span>{item}</span>
                              </label>
                              {selectedLighting.includes(item) && (
                                <div className="grid grid-cols-[72px_minmax(0,140px)] gap-2 pl-6">
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                                    type="number"
                                    placeholder="Qty"
                                    value={(lightingDetails[item]?.qty) || ''}
                                    onChange={(event) => updateLightingDetail(item, 'qty', event.target.value)}
                                  />
                                  <input
                                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                                    type="text"
                                    placeholder="Remarks"
                                    value={(lightingDetails[item]?.remarks) || ''}
                                    onChange={(event) => updateLightingDetail(item, 'remarks', event.target.value)}
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
                        <div className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-[0.14em] text-violet-600">
                          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12.55a11 11 0 0114 0M8.5 15.5a6 6 0 017 0M12 18h.01" />
                          </svg>
                          <span>WiFi</span>
                        </div>
                        <div className="space-y-3">
                          <label className="flex items-center gap-3 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700">
                            <input
                              className="h-4 w-4 accent-violet-600"
                              type="checkbox"
                              checked={wifiPreference === 'wifi'}
                              onChange={() => toggleWifiPreference('wifi')}
                            />
                            <span>With WiFi</span>
                          </label>
                          <label className="flex items-center gap-3 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700">
                            <input
                              className="h-4 w-4 accent-violet-600"
                              type="checkbox"
                              checked={wifiPreference === 'no_wifi'}
                              onChange={() => toggleWifiPreference('no_wifi')}
                            />
                            <span>No WiFi</span>
                          </label>
                          {wifiPreference === 'wifi' && (
                            <div>
                              <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Preferred WiFi Name</label>
                              <input
                                name="preferredWifiName"
                                value={formData.preferredWifiName}
                                onChange={handleChange}
                                placeholder="e.g. VenueVisor-Guest"
                                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white shadow-sm">4</div>
                      <div className="text-sm font-extrabold uppercase tracking-[0.18em] text-blue-700">Reservation Form</div>
                    </div>

                    <div className="mt-4 rounded-[24px] border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-4 sm:p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-4">
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                            <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h10M7 11h10M7 15h6M9 3h6a2 2 0 012 2v16l-5-3-5 3V5a2 2 0 012-2z" />
                            </svg>
                          </div>
                          <div>
                            <div className="text-base font-bold text-slate-900">Reservation Form Required</div>
                            <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600">Please download, complete, and secure all required signatures before submitting your request.</p>
                          </div>
                        </div>
                        <button
                          onClick={openPrintSection}
                          disabled={isGeneratingPdf}
                          className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition ${isGeneratingPdf ? 'cursor-not-allowed bg-slate-200 text-slate-500' : 'bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700'}`}
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v10m0 0l4-4m-4 4l-4-4M5 20h14" />
                          </svg>
                          <span>{isGeneratingPdf ? 'Preparing…' : 'Download Form (PDF)'}</span>
                        </button>
                      </div>

                      <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        {isEditing ? 'Review the details, then confirm that the reservation form is complete and signed.' : 'After downloading the form, complete it and obtain the required signatures.'}
                      </div>

                      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
                        <input
                          className="mt-0.5 h-4 w-4 accent-blue-700"
                          type="checkbox"
                          checked={acknowledged}
                          onChange={(event) => setAcknowledged(event.target.checked)}
                        />
                        <span>I have completed and signed the reservation form. <span className="text-rose-500">*</span></span>
                      </label>
                    </div>
                  </section>
                </div>
              </div>

              <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-8">
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    onClick={onClose}
                    className="inline-flex items-center justify-center rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={!acknowledged || isSubmitting}
                    className={`inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold transition ${acknowledged && !isSubmitting ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700' : 'cursor-not-allowed bg-slate-200 text-slate-500'}`}
                  >
                    <span>{isEditing ? 'Update Request' : 'Submit Request'}</span>
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 12h14" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {shouldRenderForm && (
          <div 
            ref={printRef}
            id="reservation-form-print"
            className="fixed left-0 top-0 bg-white w-full max-w-[816px]" 
            style={{ 
              transform: "translateX(-2000px)",
              width: "8.5in", 
              height: "13in",
              overflow: "hidden",
              paddingTop: '0.5cm',
              paddingBottom: '0.5cm',
              paddingLeft: '1cm',
              paddingRight: '1cm',
              maxWidth: '100%'
            }} 
          > 
            <div className="flex flex-col">
              <BookingPDF 
                formData={formData}
                venueName={venueName}
                venueKey={venueKey}
                selectedAudio={selectedAudio}
                selectedVideo={selectedVideo}
                selectedLighting={selectedLighting}
                audioDetails={audioDetails}
                videoDetails={videoDetails}
                lightingDetails={lightingDetails}
                handleChange={handleChange}
              />
            </div>
          </div> 
        )}

      </div> 
    </div>
  ); 
}; 
 
export default BookingFormModal;
