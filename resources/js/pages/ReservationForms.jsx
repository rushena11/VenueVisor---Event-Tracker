import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';

const ReservationForms = () => {
    const [reservations, setReservations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [openingId, setOpeningId] = useState(null);
    const [toasts, setToasts] = useState([]);

    useEffect(() => {
        try {
            const storedUser = localStorage.getItem('user');
            if (storedUser) setUser(JSON.parse(storedUser));
        } catch {
            setUser(null);
        }
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const token = localStorage.getItem('token');
                const headers = { Authorization: `Bearer ${token}` };
                const res = await axios.get('/api/reservations', { headers });
                setReservations(Array.isArray(res.data) ? res.data : []);
            } catch (error) {
                console.error('Error fetching reservation forms', error);
                setReservations([]);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const isAdmin = user?.role === 'admin' || user?.role === 'staff';

    const venueNames = {
        hrdc_hall: 'HRDC Hall',
        av_studio: 'AV Studio',
        bleacher: 'Bleacher',
        alba_hall: 'Alba Hall',
        student_center_mini_theater: 'Student Center Mini-Theater',
        cte_training_hall_2_or_3: 'CTE Training Hall',
        admin_building_2nd_floor: 'Admin Ballroom 2F',
        multi_purpose_hall_3f: 'Multi-Purpose Hall 3F',
        hum_av_theater: 'Hum. AV Theater',
        dance_studio_hall_3f: 'Dance Studio',
        cme_gym: 'CME Gym',
        library_grounds: 'Library Grounds',
        hrdc_quadrangle_stage: 'ORC Quadrangle/Stage',
        others_venue_specify: 'Others',
        classroom_specify: 'Classroom',
        laboratory_room_specify: 'Laboratory Room',
    };

    const venueKeys = Object.keys(venueNames);
    const parseDate = (s) => {
        if (!s) return null;
        if (String(s).includes('-')) {
            const [yy, mm, dd] = String(s).split('-').map(Number);
            return new Date(yy || 1970, (mm || 1) - 1, dd || 1);
        }
        const dt = new Date(s);
        return isNaN(dt.getTime()) ? null : dt;
    };

    const formatDatePH = (s) => {
        if (!s) return '';
        const d = new Date(s);
        if (isNaN(d.getTime())) return String(s);
        return new Intl.DateTimeFormat('en-PH', {
            year: 'numeric',
            month: 'long',
            day: '2-digit',
            timeZone: 'Asia/Manila'
        }).format(d);
    };

    const formatTime12h = (t) => {
        if (!t) return '';
        const [hStr, mStr] = String(t).split(':');
        const h = Number(hStr);
        const m = Number(mStr);
        if (Number.isNaN(h)) return String(t);
        const d = new Date(1970, 0, 1, h || 0, m || 0, 0);
        return new Intl.DateTimeFormat('en-PH', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
            timeZone: 'Asia/Manila'
        }).format(d).replace(' ', '');
    };

    const formatCurrencyPHP = (v) => {
        if (v === null || v === undefined || v === '') return '';
        const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.-]/g, ''));
        if (Number.isNaN(n)) return String(v);
        return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 }).format(n);
    };

    const getPrimaryVenueKey = (res) => {
        for (const key of venueKeys) {
            if (res?.[key]) return key;
        }
        return null;
    };

    const getPrimaryVenueName = (res) => {
        const key = getPrimaryVenueKey(res);
        if (key) return venueNames[key];
        const raw = String(res?.others_venue_specify || '').trim();
        if (raw && !/^\d+$/.test(raw)) return raw;
        const classroom = String(res?.classroom_specify || '').trim();
        if (classroom && !/^\d+$/.test(classroom)) return classroom;
        const lab = String(res?.laboratory_room_specify || '').trim();
        if (lab && !/^\d+$/.test(lab)) return lab;
        return 'Venue';
    };

    const addToast = (message, type = 'info') => {
        const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        setToasts(prev => [...prev, { id, message: String(message || ''), type }]);
        window.setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 4000);
    };

    const buildSelectedItems = (reservation, items) => {
        const selected = [];
        const details = {};
        items.forEach(({ label, qtyField, remarksField }) => {
            const qty = Number(reservation?.[qtyField] || 0);
            const remarks = String(reservation?.[remarksField] || '').trim();
            if (qty > 0 || remarks) {
                selected.push(label);
                details[label] = {
                    qty: qty > 0 ? String(qty) : '',
                    remarks,
                };
            }
        });
        return { selected, details };
    };

    const buildPdfPayload = (reservation) => {
        const selectedVenues = venueKeys
            .filter(key => reservation?.[key])
            .map(key => venueNames[key]);
        const extras = [];
        const classroom = String(reservation?.classroom_specify || '').trim();
        const laboratory = String(reservation?.laboratory_room_specify || '').trim();
        const others = String(reservation?.others_venue_specify || '').trim();
        if (classroom && !/^\d+$/.test(classroom)) extras.push(`Classroom: ${classroom}`);
        if (laboratory && !/^\d+$/.test(laboratory)) extras.push(`Laboratory: ${laboratory}`);
        if (others && !/^\d+$/.test(others)) extras.push(`Others: ${others}`);

        const venueName = [...selectedVenues, ...extras].join(', ');
        const audioData = buildSelectedItems(reservation, [
            { label: 'Amplifier', qtyField: 'amplifier_qty', remarksField: 'amplifier_remarks' },
            { label: 'Speaker', qtyField: 'speaker_qty', remarksField: 'speaker_remarks' },
            { label: 'Microphone', qtyField: 'microphone_qty', remarksField: 'microphone_remarks' },
            { label: 'Others', qtyField: 'audio_others_qty', remarksField: 'audio_others_remarks' },
        ]);
        const videoData = buildSelectedItems(reservation, [
            { label: 'Video Showing', qtyField: 'video_showing_qty', remarksField: 'video_showing_remarks' },
            { label: 'Video Editing', qtyField: 'video_editing_qty', remarksField: 'video_editing_remarks' },
            { label: 'Video Coverage', qtyField: 'video_coverage_qty', remarksField: 'video_coverage_remarks' },
            { label: 'Others', qtyField: 'video_others_qty', remarksField: 'video_others_remarks' },
        ]);
        const lightingData = buildSelectedItems(reservation, [
            { label: 'Follow Spot', qtyField: 'follow_spot_qty', remarksField: 'follow_spot_remarks' },
            { label: 'House Light', qtyField: 'house_light_qty', remarksField: 'house_light_remarks' },
            { label: 'Electric Fans', qtyField: 'electric_fans_qty', remarksField: 'electric_fans_remarks' },
            { label: 'Others', qtyField: 'lighting_others_qty', remarksField: 'lighting_others_remarks' },
        ]);

        return {
            activity_event: reservation?.activity_event || '',
            requesting_party: reservation?.requesting_party || '',
            requested_by: reservation?.requested_by || reservation?.user?.name || reservation?.user?.email || '',
            cte_building_room: reservation?.cte_building_room || '',
            classroom_specify: reservation?.classroom_specify || '',
            laboratory_room_specify: reservation?.laboratory_room_specify || '',
            others_venue_specify: reservation?.others_venue_specify || '',
            date_of_use: reservation?.date_of_use || '',
            inclusive_time_start: reservation?.inclusive_time_start || '',
            inclusive_time_end: reservation?.inclusive_time_end || '',
            or_number: reservation?.or_number || '',
            amount: reservation?.or_amount || '',
            or_date: reservation?.or_date || '',
            pax_count: reservation?.pax_count ?? reservation?.paxCount ?? reservation?.pax ?? null,
            venue_name: venueName,
            venue_key: selectedVenues.join(', '),
            selected_audio: audioData.selected,
            selected_video: videoData.selected,
            selected_lighting: lightingData.selected,
            audio_details: audioData.details,
            video_details: videoData.details,
            lighting_details: lightingData.details,
            wifi_preference: reservation?.wifi_preference || 'no_wifi',
        };
    };

    const openReservationPdf = async (reservation) => {
        if (!reservation?.id) return;
        setOpeningId(reservation.id);
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                throw new Error('You need to be logged in to open the PDF.');
            }
            const response = await axios.post('/api/reservations/form-pdf', buildPdfPayload(reservation), {
                responseType: 'blob',
                headers: { Authorization: `Bearer ${token}` }
            });
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const popup = window.open(url, '_blank', 'noopener,noreferrer');
            if (!popup) window.location.assign(url);
            setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
            addToast('Reservation PDF opened', 'success');
        } catch (error) {
            console.error(error);
            addToast(error?.message || 'Failed to open reservation PDF', 'error');
        } finally {
            setOpeningId(null);
        }
    };

    const filtered = useMemo(() => {
        return reservations
            .filter(r => statusFilter === 'all' ? true : String(r.status || '').toLowerCase() === statusFilter)
            .filter(r => {
                const s = searchTerm.toLowerCase();
                return (
                    String(r.id || '').includes(s) ||
                    String(r.activity_event || '').toLowerCase().includes(s) ||
                    String(r.requesting_party || '').toLowerCase().includes(s) ||
                    String(r.requested_by || r.user?.name || r.user?.email || '').toLowerCase().includes(s) ||
                    String(r.date_of_use || '').includes(s) ||
                    String(r.or_number || '').toLowerCase().includes(s)
                );
            });
    }, [reservations, searchTerm, statusFilter]);

    const counts = useMemo(() => {
        const list = Array.isArray(reservations) ? reservations : [];
        return {
            all: list.length,
            approved: list.filter(r => r.status === 'approved').length,
            pending: list.filter(r => r.status === 'pending').length,
            rejected: list.filter(r => r.status === 'rejected').length,
        };
    }, [reservations]);

    if (!isAdmin) {
        return (
            <div className="max-w-3xl mx-auto py-12">
                <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-6 text-yellow-900">
                    <div className="text-lg font-bold">Access Restricted</div>
                    <div className="mt-1 text-sm">This page is available for admin and staff users only.</div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {toasts.length > 0 && (
                <div className="fixed top-4 right-4 z-[60] w-96 max-w-[calc(100vw-2rem)] space-y-2">
                    {toasts.map(t => {
                        const theme =
                            t.type === 'success' ? 'border-green-500' :
                            t.type === 'error' ? 'border-red-500' :
                            'border-blue-500';
                        const iconColor =
                            t.type === 'success' ? 'text-green-600' :
                            t.type === 'error' ? 'text-red-600' :
                            'text-blue-600';
                        const iconPath =
                            t.type === 'success'
                                ? 'M20 6 9 17l-5-5'
                                : t.type === 'error'
                                    ? 'M6 6l12 12M18 6 6 18'
                                    : 'M12 9v4m0 4h.01';
                        return (
                            <div key={t.id} className={`bg-white border border-gray-200 ${theme} border-l-4 rounded-2xl shadow-sm p-3 flex items-start gap-3`}>
                                <div className={`mt-0.5 ${iconColor}`}>
                                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
                                        <path d={iconPath} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </div>
                                <div className="flex-1 text-sm font-semibold text-gray-900">{t.message}</div>
                                <button
                                    type="button"
                                    onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
                                    className="text-gray-400 hover:text-gray-600"
                                    aria-label="Close notification"
                                    title="Close"
                                >
                                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
                                        <path d="M6 18L18 6M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                    </svg>
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="rounded-3xl bg-white border border-gray-200 shadow-sm p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-100">
                            Reservation Form PDFs
                        </div>
                        <h1 className="mt-3 text-3xl font-bold text-gray-900">View Forms</h1>
                        <p className="mt-2 text-sm text-gray-600 max-w-2xl">
                            This page lists the reservation forms submitted by users. Each row opens the generated PDF version of the submitted form.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full lg:w-auto">
                        {[
                            { label: 'All', value: counts.all, tone: 'text-blue-700 bg-blue-50 border-blue-100' },
                            { label: 'Approved', value: counts.approved, tone: 'text-green-700 bg-green-50 border-green-100' },
                            { label: 'Pending', value: counts.pending, tone: 'text-yellow-800 bg-yellow-50 border-yellow-100' },
                            { label: 'Denied', value: counts.rejected, tone: 'text-red-700 bg-red-50 border-red-100' },
                        ].map(card => (
                            <div key={card.label} className={`rounded-2xl border px-4 py-3 ${card.tone}`}>
                                <div className="text-[11px] font-semibold uppercase tracking-wider">{card.label}</div>
                                <div className="mt-1 text-2xl font-bold text-gray-900">{card.value}</div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="inline-flex rounded-2xl border border-gray-200 bg-gray-50 p-1">
                        {[
                            { key: 'all', label: 'All' },
                            { key: 'pending', label: 'Pending' },
                            { key: 'approved', label: 'Approved' },
                            { key: 'rejected', label: 'Denied' },
                        ].map(tab => {
                            const active = statusFilter === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.key)}
                                    className={`px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-700 hover:bg-white'}`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search form ID, event, party, requester, date, or OR..."
                        className="w-full sm:w-96 rounded-2xl border border-gray-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    />
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Form ID</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Activity / Event</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Requested By</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date of Use</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Venue</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                            {loading ? (
                                <tr>
                                    <td className="px-6 py-6 text-gray-500" colSpan={7}>Loading reservation forms…</td>
                                </tr>
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td className="px-6 py-6 text-gray-500" colSpan={7}>No reservation form submissions found.</td>
                                </tr>
                            ) : (
                                filtered.map(res => {
                                    const statusStyle =
                                        res.status === 'approved' ? 'bg-green-50 text-green-700 border-green-200' :
                                        res.status === 'pending' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                        'bg-red-50 text-red-700 border-red-200';
                                    const statusLabel =
                                        res.status === 'approved' ? 'Approved' :
                                        res.status === 'pending' ? 'Pending' :
                                        'Denied';
                                    return (
                                        <tr key={res.id} className="hover:bg-gray-50 align-top">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">#{res.id}</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-gray-900">{res.activity_event || '-'}</td>
                                            <td className="px-6 py-4 text-sm text-gray-700">
                                                <div className="font-medium text-gray-900">{res.requested_by || res.user?.name || res.user?.email || '-'}</div>
                                                <div className="text-xs text-gray-500">{res.requesting_party || '-'}</div>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{formatDatePH(res.date_of_use)}</td>
                                            <td className="px-6 py-4 text-sm text-gray-700">{getPrimaryVenueName(res)}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${statusStyle}`}>
                                                    {statusLabel}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openReservationPdf(res)}
                                                    disabled={openingId === res.id}
                                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold disabled:opacity-50 disabled:cursor-not-allowed`}
                                                >
                                                    <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                                                        <path d="M4 3h8l4 4v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm8 1.5V8h3.5" />
                                                    </svg>
                                                    {openingId === res.id ? 'Opening…' : 'Open PDF'}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ReservationForms;
