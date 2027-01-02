import { useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import {
  getRuneDefinition,
  type GameState,
  type InventoryItem,
  type ItemSlot,
  type TranslationKey
} from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

const equipmentSlots: ItemSlot[] = ['weapon', 'armor', 'helmet', 'gloves', 'belt', 'boots', 'trinket'];

interface ItemBonuses {
  attack: number;
  defense: number;
  maxHealth: number;
}

interface InventoryManagerProps {
  state: GameState;
  onState: (state: GameState) => void;
}

function formatBonuses(bonuses: ItemBonuses): string {
  return [
    bonuses.attack ? `+${bonuses.attack} ATK` : '',
    bonuses.defense ? `+${bonuses.defense} DEF` : '',
    bonuses.maxHealth ? `+${bonuses.maxHealth} HP` : ''
  ].filter(Boolean).join(' · ') || '—';
}

function formatDelta(value: number, label: string): string {
  return `${value > 0 ? '+' : ''}${value} ${label}`;
}

export function InventoryManager({ state, onState }: InventoryManagerProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropSlot, setDropSlot] = useState<ItemSlot | null>(null);
  const [inventoryDragOver, setInventoryDragOver] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const getDefinition = (inventoryItem: InventoryItem) => state.items.find((item) => item.id === inventoryItem.itemId);
  const selectedItem = state.inventory.find((item) => item.id === selectedId) ?? null;

  const getBonuses = (inventoryItem: InventoryItem): ItemBonuses | null => {
    const definition = getDefinition(inventoryItem);
    if (!definition) {
      return null;
    }
    const rune = inventoryItem.runeId ? getRuneDefinition(inventoryItem.runeId) : undefined;
    return {
      attack: definition.attackBonus + (rune?.stat === 'attack' ? rune.bonus : 0),
      defense: definition.defenseBonus + (rune?.stat === 'defense' ? rune.bonus : 0),
      maxHealth: definition.maxHealthBonus + (rune?.stat === 'maxHealth' ? rune.bonus : 0)
    };
  };

  const getEquippedInSlot = (slot: ItemSlot, excludeId?: string) => state.inventory.find((inventoryItem) =>
    inventoryItem.equipped && inventoryItem.id !== excludeId && getDefinition(inventoryItem)?.slot === slot
  );

  const getComparison = (inventoryItem: InventoryItem): ItemBonuses | null => {
    const definition = getDefinition(inventoryItem);
    const bonuses = getBonuses(inventoryItem);
    if (!definition || !bonuses || inventoryItem.equipped) {
      return null;
    }
    const equipped = getEquippedInSlot(definition.slot, inventoryItem.id);
    if (!equipped) {
      return null;
    }
    const equippedBonuses = getBonuses(equipped);
    if (!equippedBonuses) {
      return null;
    }
    return {
      attack: bonuses.attack - equippedBonuses.attack,
      defense: bonuses.defense - equippedBonuses.defense,
      maxHealth: bonuses.maxHealth - equippedBonuses.maxHealth
    };
  };

  const clearDrag = () => {
    setDraggedId(null);
    setDropSlot(null);
    setInventoryDragOver(false);
  };

  const handleError = (cause: unknown) => {
    const code = cause instanceof ApiError ? cause.code : 'errorGeneric';
    const known = ['invalidInput', 'itemListed', 'invalidEquipmentSlot'] as TranslationKey[];
    setError(known.includes(code as TranslationKey) ? code as TranslationKey : 'errorGeneric');
    setNotice(null);
  };

  const updateEquipment = async (inventoryItem: InventoryItem, targetSlot?: ItemSlot) => {
    if (busy) {
      return;
    }
    clearDrag();
    setSelectedId(null);
    setError(null);
    setNotice(null);
    const definition = getDefinition(inventoryItem);
    if (!definition || inventoryItem.marketListed) {
      setError('invalidInput');
      return;
    }
    if (targetSlot && definition.slot !== targetSlot) {
      setError('invalidEquipmentSlot');
      return;
    }
    if ((targetSlot && inventoryItem.equipped) || (!targetSlot && !inventoryItem.equipped)) {
      return;
    }
    setBusy(true);
    try {
      const result = inventoryItem.equipped
        ? await api.unequipItem(inventoryItem.id)
        : await api.equipItem(inventoryItem.id);
      onState(result.state);
      setNotice(inventoryItem.equipped ? 'itemUnequipped' : 'itemEquipped');
    } catch (cause) {
      handleError(cause);
    } finally {
      setBusy(false);
    }
  };

  const selectItem = (inventoryItem: InventoryItem) => {
    if (busy || inventoryItem.marketListed) {
      return;
    }
    setSelectedId((current) => current === inventoryItem.id ? null : inventoryItem.id);
    setError(null);
    setNotice(null);
  };

  const handleItemClick = (event: MouseEvent<HTMLLIElement>, inventoryItem: InventoryItem) => {
    if ((event.target as HTMLElement).closest('button')) {
      return;
    }
    selectItem(inventoryItem);
  };

  const handleItemKeyDown = (event: KeyboardEvent<HTMLLIElement>, inventoryItem: InventoryItem) => {
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      selectItem(inventoryItem);
    }
  };

  const handleSlotClick = (slot: ItemSlot) => {
    if (selectedItem && !busy) {
      void updateEquipment(selectedItem, slot);
    }
  };

  const handleSlotKeyDown = (event: KeyboardEvent<HTMLDivElement>, slot: ItemSlot) => {
    if (selectedItem && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      handleSlotClick(slot);
    }
  };

  const getDraggedItem = (event: DragEvent) => {
    const id = event.dataTransfer.getData('text/plain') || draggedId;
    return state.inventory.find((item) => item.id === id) ?? null;
  };

  const handleDragStart = (event: DragEvent<HTMLLIElement>, inventoryItem: InventoryItem) => {
    if (busy || inventoryItem.marketListed || !getDefinition(inventoryItem)) {
      event.preventDefault();
      return;
    }
    setDraggedId(inventoryItem.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', inventoryItem.id);
  };

  const handleSlotDragOver = (event: DragEvent<HTMLDivElement>, slot: ItemSlot) => {
    event.preventDefault();
    if (!busy) {
      event.dataTransfer.dropEffect = 'move';
      setDropSlot(slot);
    }
  };

  const handleSlotDrop = (event: DragEvent<HTMLDivElement>, slot: ItemSlot) => {
    event.preventDefault();
    const inventoryItem = getDraggedItem(event);
    setDropSlot(null);
    if (inventoryItem) {
      void updateEquipment(inventoryItem, slot);
    }
  };

  const handleInventoryDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!busy) {
      event.dataTransfer.dropEffect = 'move';
      setInventoryDragOver(true);
    }
  };

  const handleInventoryDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const inventoryItem = getDraggedItem(event);
    setInventoryDragOver(false);
    if (inventoryItem) {
      void updateEquipment(inventoryItem);
    }
  };

  return (
    <div className="inventory-manager">
      <div className="inventory-manager-heading">
        <h3>{t('inventory')}</h3>
        <p className="muted">{t('dragInventoryHint')}</p>
        <p className="muted">{t('tapInventoryHint')}</p>
      </div>
      {selectedItem && (
        <p className="selection-hint">
          {t('selectedItem', { item: getDefinition(selectedItem)?.name[locale] ?? selectedItem.id })}
        </p>
      )}
      {notice && <div className="notice">{t(notice)}</div>}
      {error && <div className="error-banner">{t(error)}</div>}
      <div className="equipment-slots" aria-label={t('equipmentSlots')}>
        {equipmentSlots.map((slot) => {
          const equippedInventory = getEquippedInSlot(slot);
          const definition = equippedInventory ? getDefinition(equippedInventory) : undefined;
          return (
            <div
              key={slot}
              className={`equipment-slot${dropSlot === slot ? ' drag-over' : ''}${selectedItem ? ' selectable' : ''}`}
              role={selectedItem ? 'button' : undefined}
              tabIndex={selectedItem ? 0 : undefined}
              onClick={() => handleSlotClick(slot)}
              onKeyDown={(event) => handleSlotKeyDown(event, slot)}
              onDragOver={(event) => handleSlotDragOver(event, slot)}
              onDragLeave={() => setDropSlot((current) => current === slot ? null : current)}
              onDrop={(event) => handleSlotDrop(event, slot)}
            >
              <span className="equipment-slot-name">{t(slot)}</span>
              {definition ? (
                <span className="equipment-slot-item">
                  <span aria-hidden="true">{definition.icon}</span>
                  <strong>{definition.name[locale]}</strong>
                </span>
              ) : (
                <span className="muted">{t('emptySlot')}</span>
              )}
            </div>
          );
        })}
      </div>
      <div
        className={`inventory-drop-zone${inventoryDragOver ? ' drag-over' : ''}`}
        onDragOver={handleInventoryDragOver}
        onDragLeave={() => setInventoryDragOver(false)}
        onDrop={handleInventoryDrop}
      >
        <h4>{t('inventory')}</h4>
        {state.inventory.length === 0 ? (
          <p className="muted">{t('noInventory')}</p>
        ) : (
          <ul className="inventory-list">
            {state.inventory.map((inventoryItem) => {
              const item = getDefinition(inventoryItem);
              if (!item) {
                return null;
              }
              const bonuses = getBonuses(inventoryItem);
              const comparison = getComparison(inventoryItem);
              const tooltip = `${item.name[locale]}\n${item.description[locale]}\n${bonuses ? formatBonuses(bonuses) : ''}`;
              return (
                <li
                  key={inventoryItem.id}
                  className={`inventory-item${inventoryItem.equipped ? ' equipped' : ''}${draggedId === inventoryItem.id ? ' dragging' : ''}${selectedId === inventoryItem.id ? ' selected' : ''}`}
                  draggable={!busy && !inventoryItem.marketListed}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedId === inventoryItem.id}
                  onClick={(event) => handleItemClick(event, inventoryItem)}
                  onKeyDown={(event) => handleItemKeyDown(event, inventoryItem)}
                  onDragStart={(event) => handleDragStart(event, inventoryItem)}
                  onDragEnd={clearDrag}
                >
                  <span className="item-icon small" aria-hidden="true">{item.icon}</span>
                  <div className="inventory-item-info" title={tooltip}>
                    <strong>{item.name[locale]}</strong>
                    <small>
                      {t(item.slot)} · {inventoryItem.marketListed ? t('itemListed') : inventoryItem.equipped ? t('equipped') : t('owned')}
                    </small>
                    {bonuses && <span className="item-bonuses">{formatBonuses(bonuses)}</span>}
                    {comparison && (
                      <span className="item-comparison">
                        {t('comparison')}:{' '}
                        <span className={comparison.attack >= 0 ? 'victory' : 'defeat'}>{formatDelta(comparison.attack, 'ATK')}</span>
                        {' · '}
                        <span className={comparison.defense >= 0 ? 'victory' : 'defeat'}>{formatDelta(comparison.defense, 'DEF')}</span>
                        {' · '}
                        <span className={comparison.maxHealth >= 0 ? 'victory' : 'defeat'}>{formatDelta(comparison.maxHealth, 'HP')}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy || inventoryItem.marketListed}
                    onClick={() => void updateEquipment(inventoryItem)}
                  >
                    {inventoryItem.equipped ? t('unequip') : t('equip')}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
