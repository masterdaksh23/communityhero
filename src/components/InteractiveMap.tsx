import React, { useState, useMemo, useEffect } from "react";
import { MapPin, ZoomIn, ZoomOut, Navigation, Compass, ShieldAlert, Map as MapIcon, Layers } from "lucide-react";
import { CommunityIssue } from "../types";
import { APIProvider, Map, AdvancedMarker, Pin } from "@vis.gl/react-google-maps";

interface InteractiveMapProps {
  issues: CommunityIssue[];
  selectedIssueId: string | null;
  onSelectIssue: (issueId: string) => void;
  reportingLocation: { lat: number; lng: number; address: string } | null;
  onSelectReportingLocation: (location: { lat: number; lng: number; address: string }) => void;
  isPinningMode: boolean;
}

// Expose Google Maps Platform Key from build env
const API_KEY =
  process.env.GOOGLE_MAPS_PLATFORM_KEY ||
  (import.meta as any).env?.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
  (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
  "";
const hasValidKey = Boolean(API_KEY) && API_KEY !== "YOUR_API_KEY" && API_KEY.trim() !== "";

// Generate stylized city grid coordinates for visual roads
const ROADS = [
  // Horizontal main roads
  { x1: 5, y1: 25, x2: 95, y2: 25, name: "Grand Avenue" },
  { x1: 5, y1: 50, x2: 95, y2: 50, name: "Broadway Boulevard" },
  { x1: 5, y1: 75, x2: 95, y2: 75, name: "Central Parkway" },
  // Vertical main roads
  { x1: 25, y1: 5, x2: 25, y2: 95, name: "1st Street" },
  { x1: 50, y1: 5, x2: 50, y2: 95, name: "5th Avenue" },
  { x1: 75, y1: 5, x2: 75, y2: 95, name: "Park Road" },
  // Diagonal expressway
  { x1: 10, y1: 10, x2: 90, y2: 90, name: "Metro Expressway" }
];

const LANMARKS = [
  { x: 30, y: 35, name: "City Hall Park", type: "park" },
  { x: 65, y: 20, name: "Metro Hospital", type: "hospital" },
  { x: 45, y: 70, name: "University Campus", type: "education" },
  { x: 80, y: 60, name: "Industrial District", type: "industrial" }
];

// Helper to clean street names for accurate address matching
function getStreetName(address: string): string {
  if (!address) return "";
  const parts = address.split(",");
  const primaryPart = parts[0] || address;
  const wordParts = primaryPart.split(" ");
  if (wordParts.length > 1 && !isNaN(Number(wordParts[0]))) {
    return wordParts.slice(1).join(" ").toLowerCase().trim();
  }
  return primaryPart.toLowerCase().trim();
}

export default function InteractiveMap({
  issues,
  selectedIssueId,
  onSelectIssue,
  reportingLocation,
  onSelectReportingLocation,
  isPinningMode
}: InteractiveMapProps) {
  const [mapMode, setMapMode] = useState<"vector" | "google">("vector");
  
  // Vector map state
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const mapCenterLat = 37.7749;
  const mapCenterLng = -122.4194;

  // Google Map Center and Zoom state
  const [googleCenter, setGoogleCenter] = useState<{ lat: number; lng: number }>({
    lat: mapCenterLat,
    lng: mapCenterLng
  });

  // Active cluster state for listing nested issues on click
  const [activeCluster, setActiveCluster] = useState<{
    id: string;
    lat: number;
    lng: number;
    issues: CommunityIssue[];
  } | null>(null);

  // Grouping issues into clusters dynamically
  const clusters = useMemo(() => {
    const result: Array<{
      id: string;
      lat: number;
      lng: number;
      issues: CommunityIssue[];
    }> = [];

    const threshold = 0.0028; // approx. 280m threshold distance

    issues.forEach(issue => {
      let matchedCluster = null;

      for (const cluster of result) {
        // Calculate geographical distance
        const dLat = issue.location.lat - cluster.lat;
        const dLng = issue.location.lng - cluster.lng;
        const dist = Math.sqrt(dLat * dLat + dLng * dLng);

        const street1 = getStreetName(issue.location.address);
        const street2 = getStreetName(cluster.issues[0].location.address);
        const isSameStreet = street1 && street2 && street1 === street2;

        // Group together if within threshold distance OR on the same street and reasonably close
        if (dist < threshold || (isSameStreet && dist < threshold * 2.5)) {
          matchedCluster = cluster;
          break;
        }
      }

      if (matchedCluster) {
        matchedCluster.issues.push(issue);
        // Recalculate center centroid
        const count = matchedCluster.issues.length;
        matchedCluster.lat = matchedCluster.issues.reduce((sum, i) => sum + i.location.lat, 0) / count;
        matchedCluster.lng = matchedCluster.issues.reduce((sum, i) => sum + i.location.lng, 0) / count;
      } else {
        result.push({
          id: `cluster-${issue.id}`,
          lat: issue.location.lat,
          lng: issue.location.lng,
          issues: [issue]
        });
      }
    });

    return result;
  }, [issues]);

  // Identify if there is a selected cluster matching the selectedIssueId
  const selectedCluster = useMemo(() => {
    if (!selectedIssueId) return null;
    return clusters.find(c => c.issues.some(i => i.id === selectedIssueId)) || null;
  }, [selectedIssueId, clusters]);

  // Track the map center dynamically based on selected issue or cluster
  useEffect(() => {
    if (selectedIssueId) {
      const selected = issues.find(i => i.id === selectedIssueId);
      if (selected) {
        setGoogleCenter({
          lat: selected.location.lat,
          lng: selected.location.lng
        });
        
        // Auto open details panel if the issue belongs to a multi-issue cluster
        const containingCluster = clusters.find(c => c.issues.some(i => i.id === selectedIssueId));
        if (containingCluster && containingCluster.issues.length > 1) {
          setActiveCluster(containingCluster);
        }
      }
    }
  }, [selectedIssueId, issues, clusters]);

  // Convert real coordinate offset into SVG relative percent (10-90)
  const getSvgCoords = (lat: number, lng: number) => {
    const x = 50 + (lng - mapCenterLng) * 400;
    const y = 50 - (lat - mapCenterLat) * 400;
    return {
      x: Math.max(10, Math.min(90, x)),
      y: Math.max(10, Math.min(90, y))
    };
  };

  // Convert SVG click coordinates back to simulated Lat/Lng
  const getGeoCoords = (svgX: number, svgY: number) => {
    const lng = mapCenterLng + (svgX - 50) / 400;
    const lat = mapCenterLat - (svgY - 50) / 400;

    let closestRoad = ROADS[0];
    let minDist = 999;
    ROADS.forEach(road => {
      const midX = (road.x1 + road.x2) / 2;
      const midY = (road.y1 + road.y2) / 2;
      const dist = Math.sqrt(Math.pow(svgX - midX, 2) + Math.pow(svgY - midY, 2));
      if (dist < minDist) {
        minDist = dist;
        closestRoad = road;
      }
    });

    const houseNumber = Math.floor(100 + svgX * 8);
    const address = `${houseNumber} ${closestRoad.name}`;

    return { lat, lng, address };
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isPinningMode) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const geo = getGeoCoords(x, y);
    onSelectReportingLocation(geo);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isPinningMode) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClusterClick = (cluster: {
    id: string;
    lat: number;
    lng: number;
    issues: CommunityIssue[];
  }) => {
    if (cluster.issues.length === 1) {
      onSelectIssue(cluster.issues[0].id);
      setActiveCluster(null);
    } else {
      // Zoom slightly on vector grid or center google maps
      if (mapMode === "vector") {
        setZoom(1.35);
        const { x, y } = getSvgCoords(cluster.lat, cluster.lng);
        setPan({ x: (50 - x) * 2.5, y: (50 - y) * 2.5 });
      } else {
        setGoogleCenter({ lat: cluster.lat, lng: cluster.lng });
      }
      setActiveCluster(cluster);
    }
  };

  // Handle Missing Key View inside Google Maps tab beautifully
  if (mapMode === "google" && !hasValidKey) {
    return (
      <div className="relative w-full h-[450px] bg-[#0c0c0e] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center justify-center p-6 text-center">
        {/* Switcher stays active at the top so user is never locked out */}
        <div className="absolute top-4 left-4 z-10 flex gap-2">
          <button
            onClick={() => setMapMode("vector")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#121216] border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            Vector Grid
          </button>
          <button
            onClick={() => setMapMode("google")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 border border-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-500/10 cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5" />
            Google Maps
          </button>
        </div>

        <div className="max-w-md space-y-4 px-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-lg mb-2">
            <ShieldAlert className="w-6 h-6 animate-pulse" />
          </div>
          <h3 className="text-base font-extrabold text-white tracking-tight">Google Maps API Key Required</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Configure your API key to view live Google Maps satellite layers, interactive real-world markers, and automatic reverse geocoding addresses.
          </p>

          <div className="bg-[#09090b]/80 border border-slate-850 rounded-2xl p-4 text-left space-y-2.5 text-xs text-slate-300">
            <div>
              <span className="text-indigo-400 font-bold">1. Obtain API Key:</span>{" "}
              <a
                href="https://console.cloud.google.com/google/maps-apis/start?utm_campaign=gmp-code-assist-ais"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-400 underline hover:text-indigo-300 font-semibold"
              >
                Get Google Maps Key
              </a>
            </div>
            <div>
              <span className="text-indigo-400 font-bold">2. Inject into AI Studio Secrets:</span>
              <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-400 text-[11px]">
                <li>Click the <strong className="text-slate-200">Settings</strong> (⚙️ gear icon) in the top-right.</li>
                <li>Go to the <strong className="text-slate-200">Secrets</strong> panel.</li>
                <li>Add a secret named <code className="bg-[#121216] px-1 py-0.5 rounded text-indigo-300 font-mono text-[10px]">GOOGLE_MAPS_PLATFORM_KEY</code>.</li>
                <li>Paste your key as the value, press Enter.</li>
              </ul>
            </div>
          </div>

          <button
            onClick={() => setMapMode("vector")}
            className="w-full py-2.5 bg-[#121216] hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Continue with Vector City Map (No Key Required)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[450px] bg-[#0c0c0e] border border-slate-800 rounded-2xl overflow-hidden select-none shadow-2xl">
      
      {/* Map Mode Switcher */}
      <div className="absolute top-4 left-4 z-10 flex gap-2">
        <button
          onClick={() => setMapMode("vector")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer backdrop-blur-md ${
            mapMode === "vector"
              ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-500/20"
              : "bg-[#09090b]/90 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Vector Grid
        </button>
        <button
          onClick={() => setMapMode("google")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer backdrop-blur-md ${
            mapMode === "google"
              ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-500/20"
              : "bg-[#09090b]/90 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          Google Maps
        </button>
      </div>

      {/* Map Control Overlay for Vector Map */}
      {mapMode === "vector" && (
        <div className="absolute top-16 left-4 z-10 flex flex-col gap-2">
          <button
            onClick={() => setZoom(z => Math.min(z + 0.2, 2.5))}
            className="p-2 bg-[#09090b]/90 hover:bg-[#121216] text-slate-200 rounded-lg border border-slate-800 backdrop-blur-md transition shadow-md cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setActiveCluster(null);
            }}
            className="p-2 bg-[#09090b]/90 hover:bg-[#121216] text-slate-200 rounded-lg border border-slate-800 backdrop-blur-md transition shadow-md cursor-pointer"
            title="Reset View"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoom(z => Math.max(z - 0.2, 0.5))}
            className="p-2 bg-[#09090b]/90 hover:bg-[#121216] text-slate-200 rounded-lg border border-slate-800 backdrop-blur-md transition shadow-md cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Right Info Badges */}
      <div className="absolute top-4 right-4 z-10 flex gap-2">
        <span className="flex items-center gap-1.5 px-3 py-1 bg-indigo-500/10 text-indigo-400 text-xs font-semibold rounded-full border border-indigo-500/20 backdrop-blur-md">
          <Navigation className="w-3.5 h-3.5 animate-pulse" />
          {mapMode === "vector" ? "Interactive Vector City" : "Live Google Maps"}
        </span>
        {isPinningMode && (
          <span className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 text-amber-300 text-xs font-semibold rounded-full border border-amber-500/30 backdrop-blur-md animate-pulse">
            <MapPin className="w-3.5 h-3.5" />
            Click Map to Drop Pin
          </span>
        )}
      </div>

      {/* Map Content Render Area */}
      {mapMode === "vector" ? (
        <div
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className={`w-full h-full cursor-grab active:cursor-grabbing ${isPinningMode ? "cursor-crosshair" : ""}`}
          style={{
            transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
            transition: isDragging ? "none" : "transform 0.15s ease-out"
          }}
        >
          <svg
            onClick={handleMapClick}
            className="w-full h-full"
            viewBox="0 0 100 100"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#27272a" strokeWidth="0.12" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="#09090b" />
            <rect width="100%" height="100%" fill="url(#grid)" />

            {LANMARKS.map((mark, i) => (
              <g key={i} className="opacity-45">
                <circle
                  cx={mark.x}
                  cy={mark.y}
                  r="6"
                  fill={mark.type === "park" ? "#10b981" : mark.type === "hospital" ? "#6366f1" : "#a855f7"}
                  className="animate-pulse"
                  style={{ animationDuration: `${3 + i}s` }}
                  opacity="0.12"
                />
                <circle
                  cx={mark.x}
                  cy={mark.y}
                  r="3"
                  fill={mark.type === "park" ? "#047857" : mark.type === "hospital" ? "#4f46e5" : "#7e22ce"}
                  opacity="0.15"
                />
                <text
                  x={mark.x}
                  y={mark.y + 1.5}
                  fontSize="1.5"
                  fill="#52525b"
                  fontWeight="500"
                  textAnchor="middle"
                  className="font-sans"
                >
                  {mark.name}
                </text>
              </g>
            ))}

            {ROADS.map((road, i) => (
              <g key={i}>
                <line
                  x1={road.x1}
                  y1={road.y1}
                  x2={road.x2}
                  y2={road.y2}
                  stroke="#18181b"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <line
                  x1={road.x1}
                  y1={road.y1}
                  x2={road.x2}
                  y2={road.y2}
                  stroke="#27272a"
                  strokeWidth="1.2"
                  strokeDasharray="0.8, 0.8"
                  strokeLinecap="round"
                />
              </g>
            ))}

            {/* Render Clusters on Vector Map */}
            {clusters.map(cluster => {
              const { x, y } = getSvgCoords(cluster.lat, cluster.lng);
              const isSingle = cluster.issues.length === 1;

              if (isSingle) {
                const issue = cluster.issues[0];
                const isSelected = selectedIssueId === issue.id;

                return (
                  <g
                    key={issue.id}
                    className="cursor-pointer group"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectIssue(issue.id);
                      setActiveCluster(null);
                    }}
                  >
                    {isSelected && (
                      <circle
                        cx={x}
                        cy={y}
                        r="3.5"
                        fill="none"
                        stroke="#6366f1"
                        strokeWidth="0.4"
                        className="animate-ping"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r="2.5"
                      fill="none"
                      stroke={isSelected ? "#6366f1" : "#818cf8"}
                      strokeWidth="0.25"
                      className="opacity-0 group-hover:opacity-100 transition duration-150"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r="1.2"
                      fill={
                        issue.status === "Resolved" || issue.status === "Community Confirmed"
                          ? "#10b981"
                          : issue.severity === "High"
                          ? "#f43f5e"
                          : issue.severity === "Medium"
                          ? "#f59e0b"
                          : "#3b82f6"
                      }
                      stroke={isSelected ? "#ffffff" : "#09090b"}
                      strokeWidth="0.25"
                    />
                    <rect
                      x={x - 1.8}
                      y={y - 2.8}
                      width="3.6"
                      height="1.2"
                      rx="0.3"
                      fill="#0c0c0e"
                      stroke={isSelected ? "#6366f1" : "#27272a"}
                      strokeWidth="0.1"
                    />
                    <text
                      x={x}
                      y={y - 1.9}
                      fontSize="0.8"
                      fill={issue.severity === "High" ? "#fda4af" : "#a1a1aa"}
                      fontWeight="bold"
                      textAnchor="middle"
                      className="font-mono"
                    >
                      P:{issue.priorityScore}
                    </text>
                  </g>
                );
              }

              // Multi-issue cluster decoration
              const isClusterSelected = selectedCluster && selectedCluster.id === cluster.id;
              const isActive = activeCluster && activeCluster.id === cluster.id;
              
              let highestSeverity = "Low";
              let hasActiveHigh = false;
              cluster.issues.forEach(issue => {
                if (issue.severity === "High" && issue.status !== "Resolved") {
                  highestSeverity = "High";
                  hasActiveHigh = true;
                } else if (issue.severity === "Medium" && highestSeverity !== "High" && issue.status !== "Resolved") {
                  highestSeverity = "Medium";
                }
              });

              const clusterColor =
                highestSeverity === "High"
                  ? "#f43f5e"
                  : highestSeverity === "Medium"
                  ? "#f59e0b"
                  : "#3b82f6";

              return (
                <g
                  key={cluster.id}
                  className="cursor-pointer group"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClusterClick(cluster);
                  }}
                >
                  {/* Outer Pulsing Glow */}
                  {(isClusterSelected || isActive) && (
                    <circle
                      cx={x}
                      cy={y}
                      r="4.8"
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="0.5"
                      className="animate-ping"
                    />
                  )}
                  
                  {/* Hover ring outline */}
                  <circle
                    cx={x}
                    cy={y}
                    r="4.2"
                    fill="none"
                    stroke={isClusterSelected || isActive ? "#6366f1" : clusterColor}
                    strokeWidth="0.35"
                    className="opacity-40 group-hover:opacity-100 transition duration-150"
                  />
                  
                  {/* Central cluster bubble */}
                  <circle
                    cx={x}
                    cy={y}
                    r="2.6"
                    fill={clusterColor}
                    stroke={isClusterSelected || isActive ? "#ffffff" : "#09090b"}
                    strokeWidth="0.45"
                  />

                  {/* Number of issues notification overlay */}
                  <rect
                    x={x - 1.8}
                    y={y - 4.2}
                    width="3.6"
                    height="1.3"
                    rx="0.4"
                    fill="#312e81"
                    stroke="#ffffff"
                    strokeWidth="0.12"
                  />
                  <text
                    x={x}
                    y={y - 3.2}
                    fontSize="0.9"
                    fill="#ffffff"
                    fontWeight="extrabold"
                    textAnchor="middle"
                    className="font-sans"
                  >
                    {cluster.issues.length}
                  </text>

                  {/* Micro active High alarm dot */}
                  {hasActiveHigh && (
                    <circle
                      cx={x + 1.6}
                      cy={y - 1.6}
                      r="0.5"
                      fill="#ef4444"
                      className="animate-pulse"
                    />
                  )}
                </g>
              );
            })}

            {reportingLocation && (() => {
              const { x, y } = getSvgCoords(reportingLocation.lat, reportingLocation.lng);
              return (
                <g>
                  <circle
                    cx={x}
                    cy={y}
                    r="4"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="0.3"
                    className="animate-pulse"
                  />
                  <path
                    d={`M ${x} ${y - 3} L ${x - 1.5} ${y - 1.5} A 2 2 0 0 1 ${x + 1.5} ${y - 1.5} Z`}
                    fill="#f59e0b"
                    stroke="#ffffff"
                    strokeWidth="0.2"
                  />
                  <circle cx={x} cy={y} r="0.6" fill="#09090b" />
                </g>
              );
            })()}
          </svg>
        </div>
      ) : (
        /* Real Interactive Google Map view wrap with APIProvider */
        <div className="w-full h-full relative">
          <APIProvider apiKey={API_KEY} version="weekly">
            <Map
              center={googleCenter}
              zoom={14}
              mapId="DEMO_MAP_ID"
              colorScheme="DARK"
              gestureHandling="cooperative"
              disableDefaultUI={false}
              onCameraChanged={(ev: any) => {
                setGoogleCenter(ev.detail.center);
              }}
              onClick={(e: any) => {
                if (!isPinningMode) return;
                const latLng = e.detail?.latLng;
                if (latLng) {
                  const lat = latLng.lat;
                  const lng = latLng.lng;
                  
                  // Safe check for window.google instance
                  const googleInst = (window as any).google;
                  if (googleInst && googleInst.maps && googleInst.maps.Geocoder) {
                    const geocoder = new googleInst.maps.Geocoder();
                    geocoder.geocode({ location: { lat, lng } }, (results: any, status: any) => {
                      if (status === "OK" && results?.[0]) {
                        onSelectReportingLocation({
                          lat,
                          lng,
                          address: results[0].formatted_address
                        });
                      } else {
                        onSelectReportingLocation({
                          lat,
                          lng,
                          address: `${lat.toFixed(5)}, ${lng.toFixed(5)} (Dropped Pin)`
                        });
                      }
                    });
                  } else {
                    onSelectReportingLocation({
                      lat,
                      lng,
                      address: `${lat.toFixed(5)}, ${lng.toFixed(5)} (Dropped Pin)`
                    });
                  }
                }
              }}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: "100%", height: "100%" }}
            >
              {/* Dynamic Map Marker Clusters */}
              {clusters.map(cluster => {
                const isSingle = cluster.issues.length === 1;

                if (isSingle) {
                  const issue = cluster.issues[0];
                  const isSelected = selectedIssueId === issue.id;
                  const pinBg =
                    issue.status === "Resolved" || issue.status === "Community Confirmed"
                      ? "#10b981"
                      : issue.severity === "High"
                      ? "#f43f5e"
                      : issue.severity === "Medium"
                      ? "#f59e0b"
                      : "#3b82f6";

                  return (
                    <AdvancedMarker
                      key={issue.id}
                      position={{ lat: issue.location.lat, lng: issue.location.lng }}
                      onClick={() => {
                        onSelectIssue(issue.id);
                        setActiveCluster(null);
                      }}
                    >
                      <Pin
                        background={pinBg}
                        borderColor={isSelected ? "#ffffff" : "#09090b"}
                        glyphColor={isSelected ? "#ffffff" : "#0c0c0e"}
                        scale={isSelected ? 1.25 : 0.95}
                      />
                    </AdvancedMarker>
                  );
                }

                // Multiple Issue Cluster Node
                const isClusterSelected = selectedCluster && selectedCluster.id === cluster.id;
                const isActive = activeCluster && activeCluster.id === cluster.id;

                let highestSeverity = "Low";
                cluster.issues.forEach(issue => {
                  if (issue.severity === "High" && issue.status !== "Resolved") {
                    highestSeverity = "High";
                  } else if (issue.severity === "Medium" && highestSeverity !== "High" && issue.status !== "Resolved") {
                    highestSeverity = "Medium";
                  }
                });

                const clusterBg =
                  highestSeverity === "High"
                    ? "bg-rose-600 shadow-rose-600/30 border-rose-400 text-rose-50"
                    : highestSeverity === "Medium"
                    ? "bg-amber-600 shadow-amber-600/30 border-amber-400 text-amber-50"
                    : "bg-blue-600 shadow-blue-600/30 border-blue-400 text-blue-50";

                return (
                  <AdvancedMarker
                    key={cluster.id}
                    position={{ lat: cluster.lat, lng: cluster.lng }}
                    onClick={() => handleClusterClick(cluster)}
                  >
                    <div className={`relative flex items-center justify-center w-9 h-9 rounded-full ${clusterBg} border-2 shadow-xl cursor-pointer hover:scale-105 active:scale-95 transition duration-150 ${
                      isClusterSelected || isActive ? "ring-4 ring-indigo-500 ring-offset-2 ring-offset-slate-950" : ""
                    }`}>
                      {/* Cluster indicator background wave */}
                      {(isClusterSelected || isActive) && (
                        <span className="absolute inset-0 rounded-full bg-indigo-500/20 animate-ping" />
                      )}
                      
                      <span className="text-xs font-black tracking-tight select-none">{cluster.issues.length}</span>
                      
                      {/* Tiny overlay badge */}
                      <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center bg-indigo-600 text-white border border-slate-900 rounded-full text-[8px] font-extrabold shadow-md">
                        +
                      </span>
                    </div>
                  </AdvancedMarker>
                );
              })}

              {/* Reporting Temporary Dropped Pin cursor */}
              {reportingLocation && (
                <AdvancedMarker
                  position={{ lat: reportingLocation.lat, lng: reportingLocation.lng }}
                >
                  <Pin
                    background="#f59e0b"
                    borderColor="#ffffff"
                    glyphColor="#09090b"
                    scale={1.2}
                  />
                </AdvancedMarker>
              )}
            </Map>
          </APIProvider>
        </div>
      )}

      {/* Floating Active Cluster Detail Drawer Panel */}
      {activeCluster && activeCluster.issues.length > 1 && (
        <div className="absolute bottom-16 right-4 left-4 md:left-auto md:w-[400px] z-20 bg-[#0c0c0f]/95 border border-slate-800 rounded-2xl shadow-2xl backdrop-blur-md overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          
          {/* Header */}
          <div className="flex items-center justify-between p-3.5 border-b border-slate-800/60 bg-slate-950/50">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-5.5 h-5.5 rounded-lg bg-indigo-600 text-white text-xs font-black">
                {activeCluster.issues.length}
              </div>
              <div>
                <h4 className="text-xs font-black text-white uppercase tracking-wider">
                  Issue Cluster
                </h4>
                <p className="text-[10px] text-slate-400 font-medium">
                  {getStreetName(activeCluster.issues[0].location.address)
                    ? `Reports near ${getStreetName(activeCluster.issues[0].location.address)}`
                    : "Multiple reports in close proximity"}
                </p>
              </div>
            </div>
            
            <button
              onClick={() => setActiveCluster(null)}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
              title="Close Panel"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* List of issues inside the cluster */}
          <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-850/80 custom-scrollbar">
            {activeCluster.issues.map(issue => {
              const isSelected = selectedIssueId === issue.id;
              
              const severityBadgeColor =
                issue.severity === "High"
                  ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                  : issue.severity === "Medium"
                  ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                  : "bg-blue-500/10 text-blue-400 border-blue-500/20";

              const statusBadgeColor =
                issue.status === "Resolved" || issue.status === "Community Confirmed"
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-slate-500/10 text-slate-400 border-slate-500/20";

              return (
                <div
                  key={issue.id}
                  onClick={() => onSelectIssue(issue.id)}
                  className={`flex flex-col gap-1 p-3 hover:bg-slate-900/50 transition cursor-pointer ${
                    isSelected ? "bg-indigo-600/10 border-l-2 border-indigo-500" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-black text-slate-200">
                      {issue.category}
                    </span>
                    <div className="flex gap-1.5">
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded-md border ${severityBadgeColor}`}>
                        {issue.severity}
                      </span>
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded-md border ${statusBadgeColor}`}>
                        {issue.status}
                      </span>
                    </div>
                  </div>
                  
                  <p className="text-[11px] text-slate-400 line-clamp-1 font-medium">
                    {issue.description}
                  </p>
                  
                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-0.5">
                    <span>by {issue.reporterName}</span>
                    <span className="text-indigo-400 font-bold">Priority: P:{issue.priorityScore}</span>
                  </div>
                </div>
              );
            })}
          </div>
          
          <div className="bg-[#09090c]/40 p-2 text-center border-t border-slate-800">
            <span className="text-[10px] text-slate-400 font-medium">
              Select a report above to verify, comment, or track resolution status.
            </span>
          </div>

        </div>
      )}

      {/* Map Legend Overlay */}
      <div className="absolute bottom-4 left-4 z-10 flex flex-wrap gap-x-4 gap-y-1.5 max-w-[calc(100%-2rem)] px-3 py-2 bg-[#0c0c0e]/95 border border-slate-800 rounded-xl backdrop-blur-md text-[10px] text-slate-300">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-slate-900" />
          <span>High Severity</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-slate-900" />
          <span>Medium Severity</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-slate-900" />
          <span>Low Severity</span>
        </div>
        <div className="flex items-center gap-1.5 border-l border-slate-800 pl-4">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-slate-900" />
          <span>Resolved</span>
        </div>
      </div>

      {/* Geographic center watermark */}
      <div className="absolute bottom-4 right-4 text-slate-500 text-[10px] font-mono select-none">
        {mapMode === "vector" ? (
          <>LAT: {mapCenterLat.toFixed(4)}N / LNG: {mapCenterLng.toFixed(4)}W</>
        ) : (
          <>LAT: {googleCenter.lat.toFixed(4)}N / LNG: {googleCenter.lng.toFixed(4)}W</>
        )}
      </div>

    </div>
  );
}
