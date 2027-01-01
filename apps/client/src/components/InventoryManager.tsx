import { useState, type DragEvent } from 'react';
import type { GameState, InventoryItem, ItemSlot, TranslationKey } from '@krokommo/shared';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.js';

const equipmentSlots: ItemSlot[] = ['weapon', 'armor', 'helmet', 'gloves', 'belt', 'boots', 'trinket'];

interface InventoryManagerProps {
  state: GameState;
  onState: (state: GameState) => void;
}

export function InventoryManager({ state, onState }: InventoryManagerProps) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropSlot, setDropSlot] = useState<ItemSlot | null>(null);
  const [inventoryDragOver, setInventoryDragOver] = useState(false);

  const getDefinition = (inventoryItem: InventoryItem) => state.items.find((item) => item.id === inventoryItem.itemId);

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
      </div>
      {notice && <div className="notice">{t(notice)}</div>}
      {error && <div className="error-banner">{t(error)}</div>}
      <div className="equipment-slots" aria-label={t('equipmentSlots')}>
        {equipmentSlots.map((slot) => {
          const equippedInventory = state.inventory.find((inventoryItem) =>
            inventoryItem.equipped && getDefinition(inventoryItem)?.slot === slot
          );
          const definition = equippedInventory ? getDefinition(equippedInventory) : undefined;
          return (
            <div
              key={slot}
              className={`equipment-slot${dropSlot === slot ? ' drag-over' : ''}`}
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
              return (
                <li
                  key={inventoryItem.id}
                  className={`inventory-item${inventoryItem.equipped ? ' equipped' : ''}${draggedId === inventoryItem.id ? ' dragging' : ''}`}
                  draggable={!busy && !inventoryItem.marketListed}
                  onDragStart={(event) => handleDragStart(event, inventoryItem)}
                  onDragEnd={clearDrag}
                >
                  <span className="item-icon small" aria-hidden="true">{item.icon}</span>
                  <div>
                    <strong>{item.name[locale]}</strong>
                    <small>
                      {t(item.slot)} · {inventoryItem.marketListed ? t('itemListed') : inventoryItem.equipped ? t('equipped') : t('owned')}
                    </small>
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
