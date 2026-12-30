import { getEquippedItems, type InventoryItem, type ItemDefinition } from '@krokommo/shared';
import { useI18n } from '../i18n.js';

export function CharacterPreview({ inventory, items }: { inventory: InventoryItem[]; items: ItemDefinition[] }) {
  const { t, locale } = useI18n();
  const equipped = getEquippedItems(inventory, items);
  const weapon = equipped.find((item) => item.slot === 'weapon');
  const armor = equipped.find((item) => item.slot === 'armor');
  const trinket = equipped.find((item) => item.slot === 'trinket');
  const helmet = equipped.find((item) => item.slot === 'helmet');
  const gloves = equipped.find((item) => item.slot === 'gloves');
  const belt = equipped.find((item) => item.slot === 'belt');
  const boots = equipped.find((item) => item.slot === 'boots');
  const equipmentColor = (item?: ItemDefinition) => item?.rarity === 'epic'
    ? '#b58ae0'
    : item?.rarity === 'rare'
      ? '#6f9fd8'
      : '#8b5a2b';
  const bladeColor = weapon?.id === 'gladiator-blade'
    ? '#f0cc82'
    : weapon?.id === 'iron-sword'
      ? '#d7dee8'
      : '#9a8f85';
  const armorColor = armor?.id === 'chain-armor' ? '#9aa4b2' : '#8b5a2b';

  return (
    <div className="character-preview">
      <svg className="character-svg" viewBox="0 0 240 320" role="img" aria-label={t('character')}>
        <ellipse cx="120" cy="292" rx="72" ry="14" fill="rgba(0, 0, 0, 0.35)" />
        <rect x="91" y="218" width="24" height="66" rx="9" fill="#3b2f2a" />
        <rect x="125" y="218" width="24" height="66" rx="9" fill="#3b2f2a" />
        <rect x="80" y="126" width="80" height="104" rx="26" fill="#6b4f3a" />
        {armor && (
          <path
            d="M80 148 Q120 126 160 148 L160 208 Q120 232 80 208 Z"
            fill={armorColor}
            stroke="#d8a94e"
            strokeWidth="3"
          />
        )}
        <rect x="58" y="138" width="22" height="82" rx="11" fill="#6b4f3a" />
        <rect x="160" y="138" width="22" height="82" rx="11" fill="#6b4f3a" />
        {gloves && (
          <>
            <circle cx="69" cy="220" r="12" fill={equipmentColor(gloves)} />
            <circle cx="171" cy="220" r="12" fill={equipmentColor(gloves)} />
          </>
        )}
        {belt && <rect x="80" y="194" width="80" height="14" rx="4" fill={equipmentColor(belt)} stroke="#d8a94e" strokeWidth="2" />}
        <circle cx="120" cy="92" r="40" fill="#c98e5a" />
        {helmet && (
          <path d="M80 92 Q120 42 160 92 L160 104 Q120 82 80 104 Z" fill={equipmentColor(helmet)} stroke="#d8a94e" strokeWidth="2" />
        )}
        <circle cx="105" cy="88" r="4" fill="#171310" />
        <circle cx="135" cy="88" r="4" fill="#171310" />
        <path d="M108 108 Q120 116 132 108" fill="none" stroke="#171310" strokeWidth="3" strokeLinecap="round" />
        {boots && (
          <>
            <rect x="91" y="250" width="24" height="34" rx="8" fill={equipmentColor(boots)} />
            <rect x="125" y="250" width="24" height="34" rx="8" fill={equipmentColor(boots)} />
          </>
        )}
        {weapon && (
          <g transform="translate(178 164) rotate(18)">
            <rect x="-4" y="-78" width="8" height="82" rx="3" fill={bladeColor} />
            <polygon points="-4,-78 0,-94 4,-78" fill={bladeColor} />
            <rect x="-15" y="2" width="30" height="7" rx="3" fill="#d8a94e" />
            <rect x="-4" y="9" width="8" height="28" rx="3" fill="#5a3a22" />
          </g>
        )}
        {trinket && (
          <g>
            <path d="M98 124 Q120 148 142 124" fill="none" stroke="#d8a94e" strokeWidth="4" />
            <circle cx="120" cy="148" r="11" fill="#b58ae0" stroke="#f0cc82" strokeWidth="3" />
          </g>
        )}
      </svg>
      <div className="equipped-summary">
        <h3>{t('equippedItems')}</h3>
        {equipped.length === 0 ? (
          <p className="muted">{t('noEquipment')}</p>
        ) : (
          <ul>
            {equipped.map((item) => (
              <li key={item.id}>
                <span aria-hidden="true">{item.icon}</span>
                {item.name[locale]}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
