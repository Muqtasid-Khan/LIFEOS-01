import { useId } from 'react';

export type LioAvatarState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'responding'
  | 'offline';

interface LioRobotAvatarProps {
  state: LioAvatarState;
  size?: 'launcher' | 'header';
  className?: string;
}

export function LioRobotAvatar({
  state,
  size = 'launcher',
  className = '',
}: LioRobotAvatarProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const dims = size === 'header' ? 44 : 46;

  const isOffline = state === 'offline';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const isResponding = state === 'responding';

  const bodyAnimClass = isOffline
    ? ''
    : isResponding
      ? 'lio-respond-nod'
      : 'lio-float';

  const eyeFill = isOffline
    ? '#6E776E'
    : isListening || isSpeaking
      ? '#F5E7C8'
      : '#D8C5A5';

  const crestNodeFill = isOffline
    ? '#636B62'
    : isListening
      ? '#F5E7C8'
      : isThinking || isSpeaking
        ? '#C6A76C'
        : '#A6B39A';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: dims, height: dims }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 80 80"
        width={dims}
        height={dims}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          {/* Matte anodized forest green 3D head chassis */}
          <radialGradient id={`lio-shell-${uid}`} cx="36%" cy="26%" r="72%">
            <stop offset="0%" stopColor="#2C6554" />
            <stop offset="52%" stopColor="#183D32" />
            <stop offset="100%" stopColor="#0D221B" />
          </radialGradient>

          {/* Sculpted chamfered crown band */}
          <linearGradient id={`lio-crown-${uid}`} x1="18" y1="12" x2="62" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EAE0CE" />
            <stop offset="50%" stopColor="#D8C5A5" />
            <stop offset="100%" stopColor="#9F865E" />
          </linearGradient>

          {/* Brushed champagne metallic ear pods & collar */}
          <linearGradient id={`lio-metal-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EAE0CE" />
            <stop offset="48%" stopColor="#C6A76C" />
            <stop offset="100%" stopColor="#8B734B" />
          </linearGradient>

          {/* Obsidian glass visor */}
          <linearGradient id={`lio-visor-${uid}`} x1="20" y1="24" x2="60" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D211B" />
            <stop offset="55%" stopColor="#071410" />
            <stop offset="100%" stopColor="#040C09" />
          </linearGradient>

          {/* Subtle visor glass reflection */}
          <linearGradient id={`lio-glass-${uid}`} x1="22" y1="24" x2="52" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5F1E8" stopOpacity="0.24" />
            <stop offset="65%" stopColor="#F5F1E8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0" />
          </linearGradient>

          {/* Ambient back glow */}
          <radialGradient id={`lio-aura-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isListening ? '#C6A76C' : '#A6B39A'} stopOpacity={isOffline ? 0 : 0.34} />
            <stop offset="100%" stopColor="#183D32" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse
          cx="40"
          cy="73"
          rx="18"
          ry="3.6"
          fill="#0B1C16"
          className={isOffline ? 'opacity-25' : 'lio-shadow-breath'}
        />

        {/* Subtle state aura */}
        {!isOffline && (
          <circle
            cx="40"
            cy="40"
            r="34"
            fill={`url(#lio-aura-${uid})`}
            className={isListening ? 'lio-listen-pulse' : ''}
          />
        )}

        <g className={bodyAnimClass}>
          {/* Acoustic Listening Arcs (only visible while listening) */}
          {isListening && (
            <g className="lio-listen-pulse" opacity="0.9">
              <path
                d="M11 33 C7.5 37.5, 7.5 44.5, 11 49"
                stroke="#D8C5A5"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M69 33 C72.5 37.5, 72.5 44.5, 69 49"
                stroke="#D8C5A5"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Sculpted Shoulder Collar */}
          <path
            d="M27 60 C27 56, 53 56, 53 60 L56 66 C50 68.5, 30 68.5, 24 66 Z"
            fill={`url(#lio-shell-${uid})`}
            stroke="#366E5C"
            strokeWidth="0.9"
          />
          <path
            d="M31 59.5 C36 61.5, 44 61.5, 49 59.5"
            stroke={`url(#lio-metal-${uid})`}
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Top Sensor Crest & Node */}
          <path
            d="M36 16 L37.8 9.5 C38.3 8.2, 41.7 8.2, 42.2 9.5 L44 16 Z"
            fill={`url(#lio-metal-${uid})`}
          />
          <circle
            cx="40"
            cy="8.5"
            r="2.9"
            fill={crestNodeFill}
            stroke="#0F2820"
            strokeWidth="0.9"
          />

          {/* Brushed Metallic Ear Pods (left & right 3D depth) */}
          <rect
            x="11.5"
            y="31"
            width="7.5"
            height="19"
            rx="3.75"
            fill={`url(#lio-metal-${uid})`}
            stroke="#0F2820"
            strokeWidth="0.9"
          />
          <rect
            x="61"
            y="31"
            width="7.5"
            height="19"
            rx="3.75"
            fill={`url(#lio-metal-${uid})`}
            stroke="#0F2820"
            strokeWidth="0.9"
          />
          <line x1="14.5" y1="36" x2="14.5" y2="45" stroke="#183D32" strokeWidth="1.4" strokeLinecap="round" opacity="0.65" />
          <line x1="65.5" y1="36" x2="65.5" y2="45" stroke="#183D32" strokeWidth="1.4" strokeLinecap="round" opacity="0.65" />

          {/* Main 3D Rounded Robot Head Shell */}
          <rect
            x="16"
            y="15.5"
            width="48"
            height="43"
            rx="19"
            fill={`url(#lio-shell-${uid})`}
            stroke="#2E6454"
            strokeWidth="1.2"
          />

          {/* Champagne Brow Accent Rim */}
          <path
            d="M24 20.5 C32 17.6, 48 17.6, 56 20.5"
            stroke={`url(#lio-crown-${uid})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.92"
          />

          {/* Recessed Obsidian Glass Visor */}
          <rect
            x="20.5"
            y="24"
            width="39"
            height="28.5"
            rx="12.5"
            fill={`url(#lio-visor-${uid})`}
            stroke="#C6A76C"
            strokeOpacity={isOffline ? 0.28 : 0.68}
            strokeWidth="1.15"
          />

          {/* Curved Visor Specular Reflection */}
          <path
            d="M24 31 C24 27, 27.5 25.5, 33.5 25.5 L49.5 25.5 C53 25.5, 55.5 27.2, 56.2 29.8 C45 30.8, 34 34, 24 37.5 Z"
            fill={`url(#lio-glass-${uid})`}
          />

          {/* Expressive Digital Eyes */}
          {isOffline ? (
            <g opacity="0.72">
              <path
                d="M27.5 37.5 Q31.5 39.8 35.5 37.5"
                stroke={eyeFill}
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d="M44.5 37.5 Q48.5 39.8 52.5 37.5"
                stroke={eyeFill}
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g className={isListening || isThinking ? '' : 'lio-eye-blink'}>
              {/* Left Eye */}
              <rect
                x="27.5"
                y={isListening ? 32 : 33}
                width="7.2"
                height={isListening ? 8.8 : 7.8}
                rx="3.6"
                fill={eyeFill}
              />
              {/* Right Eye */}
              <rect
                x="45.3"
                y={isListening ? 32 : 33}
                width="7.2"
                height={isListening ? 8.8 : 7.8}
                rx="3.6"
                fill={eyeFill}
              />
              {/* Crisp optical eye catchlights for intelligent warmth */}
              <circle cx="29.8" cy={isListening ? 34.4 : 35.1} r="1.15" fill="#FFFDF8" opacity="0.92" />
              <circle cx="47.6" cy={isListening ? 34.4 : 35.1} r="1.15" fill="#FFFDF8" opacity="0.92" />
            </g>
          )}

          {/* Lower Visor State Indicator: Speaking Waveform / Thinking Orbital Dots / Calm Smile Arc */}
          {isSpeaking ? (
            <g>
              {[0, 1, 2, 3, 4].map((idx) => {
                const x = 32 + idx * 3.8;
                const h = idx === 2 ? 6.2 : idx === 1 || idx === 3 ? 4.8 : 3.4;
                const y = 46 - h / 2;
                return (
                  <rect
                    key={idx}
                    x={x}
                    y={y}
                    width="2.1"
                    height={h}
                    rx="1.05"
                    fill="#F5E7C8"
                    className="lio-speak-bar"
                    style={{ animationDelay: `${idx * 95}ms` }}
                  />
                );
              })}
            </g>
          ) : isThinking ? (
            <g>
              {[0, 1, 2].map((idx) => (
                <circle
                  key={idx}
                  cx={34.5 + idx * 5.5}
                  cy={46}
                  r="1.7"
                  fill="#D8C5A5"
                  className="lio-think-dot"
                  style={{ animationDelay: `${idx * 170}ms` }}
                />
              ))}
            </g>
          ) : isOffline ? (
            <line
              x1="36"
              y1="46"
              x2="44"
              y2="46"
              stroke="#6E776E"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.7"
            />
          ) : (
            <path
              d={isListening ? 'M35.5 45.2 Q40 47.4 44.5 45.2' : 'M36 45.5 Q40 48.2 44 45.5'}
              stroke={isListening ? '#F5E7C8' : '#A6B39A'}
              strokeWidth="1.85"
              strokeLinecap="round"
              opacity="0.9"
            />
          )}
        </g>
      </svg>
    </div>
  );
}
