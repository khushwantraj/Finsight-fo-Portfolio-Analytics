
import React, { useState } from 'react';
import type { Investment } from '../types';
import { XMarkIcon, PencilIcon, TrashIcon, CheckIcon } from './Icons';

interface ManageCategoriesModalProps {
  onClose: () => void;
  categories: string[];
  investments: Investment[];
  addCategory: (name: string) => void;
  updateCategory: (oldName: string, newName: string) => void;
  deleteCategory: (name: string) => void;
}

const ManageCategoriesModal: React.FC<ManageCategoriesModalProps> = ({ 
    onClose, categories, investments, addCategory, updateCategory, deleteCategory 
}) => {
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingCategory, setEditingCategory] = useState<{ oldName: string; newName: string } | null>(null);
    const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);

    const isNameDuplicate = (name: string) => categories.some(c => c.toLowerCase() === name.toLowerCase());

    const handleAddCategory = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = newCategoryName.trim();
        if (trimmedName && !isNameDuplicate(trimmedName)) {
            addCategory(trimmedName);
            setNewCategoryName('');
        }
    };
    
    const handleStartEdit = (name: string) => {
        setConfirmDeleteName(null);
        setEditingCategory({ oldName: name, newName: name });
    };

    const handleCancelEdit = () => {
        setEditingCategory(null);
    };

    const handleSaveEdit = () => {
        if (!editingCategory) return;
        const trimmedNewName = editingCategory.newName.trim();
        if (trimmedNewName && trimmedNewName !== editingCategory.oldName && !isNameDuplicate(trimmedNewName)) {
            updateCategory(editingCategory.oldName, trimmedNewName);
        }
        setEditingCategory(null);
    };

    const defaultCategories = ['Stocks', 'Mutual Funds', 'Real Estate', 'Gold', 'Bonds'];

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
            <div className="bg-white dark:bg-[#111B2E] p-6 rounded-xl shadow-xl w-full max-w-lg m-4 border border-slate-200 dark:border-slate-700 flex flex-col max-h-[90vh]">
                <div className="flex justify-between items-center mb-6 flex-shrink-0">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white" data-preserve="true">Manage Investment Categories</h2>
                    <button onClick={onClose} aria-label="Close modal" className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                        <XMarkIcon className="h-6 w-6" />
                    </button>
                </div>

                <div className="overflow-y-auto space-y-6">
                    {/* Add Category Form */}
                    <form onSubmit={handleAddCategory} className="space-y-2">
                         <label htmlFor="new-category" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Add New Category</label>
                         <div className="flex gap-2">
                            <input
                                id="new-category"
                                type="text"
                                value={newCategoryName}
                                onChange={(e) => setNewCategoryName(e.target.value)}
                                placeholder="e.g., Crypto"
                                className="flex-grow block w-full px-3 py-2 bg-white dark:bg-[#0B1426] border border-slate-300 dark:border-slate-700 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm text-slate-900 dark:text-white"
                            />
                            <button
                                type="submit"
                                disabled={!newCategoryName.trim() || isNameDuplicate(newCategoryName)}
                                className="px-4 py-2 bg-[#2563EB] text-white font-semibold rounded-md hover:bg-blue-700 disabled:bg-slate-400 dark:disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors"
                            >
                                Add
                            </button>
                         </div>
                    </form>

                    {/* Category List */}
                    <div className="space-y-2">
                        {categories.map(category => {
                            const isDefault = defaultCategories.includes(category);
                            const isBeingEdited = editingCategory?.oldName === category;
                            const investmentsInCategory = investments.filter(inv => inv.type === category).length;
                            const canDelete = investmentsInCategory === 0 && !isDefault;

                            return (
                                <div key={category} className="bg-slate-50 dark:bg-[#172338] border border-slate-200 dark:border-slate-700/60 p-3 rounded-md flex items-center justify-between gap-2">
                                    {isBeingEdited ? (
                                        <input
                                            type="text"
                                            value={editingCategory.newName}
                                            onChange={(e) => setEditingCategory({ ...editingCategory, newName: e.target.value })}
                                            className="flex-grow block w-full px-2 py-1 bg-white dark:bg-[#0B1426] border border-[#2563EB] rounded-md shadow-sm focus:outline-none sm:text-sm text-slate-900 dark:text-white"
                                            autoFocus
                                        />
                                    ) : (
                                        <span className="font-medium text-slate-900 dark:text-white">{category}</span>
                                    )}

                                    <div className="flex items-center gap-2 flex-shrink-0">
                                        {isBeingEdited ? (
                                            <>
                                                <button onClick={handleSaveEdit} aria-label={`Save ${category}`} className="text-positive hover:text-emerald-500"><CheckIcon className="h-5 w-5"/></button>
                                                <button onClick={handleCancelEdit} aria-label={`Cancel editing ${category}`} className="text-slate-400 hover:text-slate-700 dark:hover:text-white"><XMarkIcon className="h-5 w-5"/></button>
                                            </>
                                        ) : confirmDeleteName === category ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        deleteCategory(category);
                                                        setConfirmDeleteName(null);
                                                    }}
                                                    className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-500"
                                                >
                                                    Confirm
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteName(null)}
                                                    className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs hover:bg-slate-300 dark:hover:bg-slate-600"
                                                >
                                                    Cancel
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button onClick={() => handleStartEdit(category)} aria-label={`Edit ${category}`} className="text-slate-500 hover:text-[#2563EB] dark:text-slate-400 dark:hover:text-primary"><PencilIcon className="h-5 w-5"/></button>
                                                <button 
                                                    onClick={() => setConfirmDeleteName(category)}
                                                    disabled={!canDelete}
                                                    aria-label={`Delete ${category}`}
                                                    className="text-slate-500 hover:text-negative dark:text-slate-400 disabled:text-slate-300 dark:disabled:text-slate-600 disabled:cursor-not-allowed"
                                                    title={isDefault ? "Cannot delete a default category." : !canDelete ? `Cannot delete: ${investmentsInCategory} investment(s) in this category.` : "Delete category"}
                                                >
                                                    <TrashIcon className="h-5 w-5"/>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ManageCategoriesModal;