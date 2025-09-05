document.addEventListener('DOMContentLoaded', () => {
    // --- Variables y elementos del DOM ---
    const navLinks = document.querySelectorAll('.nav-links a');
    const sections = document.querySelectorAll('.container section');
    const menuToggle = document.getElementById('menu-toggle');
    const navList = document.getElementById('nav-links');

    const addClientBtn = document.getElementById('add-client-btn');
    const addExpenseBtn = document.getElementById('add-expense-btn');
    const exportExcelBtn = document.getElementById('export-excel-btn');
    const importExcelInput = document.getElementById('import-excel-input');
    const clearPaidClientsBtn = document.getElementById('clear-paid-clients-btn');
    
    // Contenedor principal de modales
    const modalContainer = document.getElementById('modal-container');
    
    // Modales específicos
    const addClientModal = document.getElementById('add-client-modal');
    const addPaymentModal = document.getElementById('add-payment-modal');
    const addExpenseModal = document.getElementById('add-expense-modal');
    const editClientModal = document.getElementById('edit-client-modal');
    const deleteConfirmModal = document.getElementById('delete-confirm-modal');
    
    const closeButtons = document.querySelectorAll('.close-btn');

    // Formularios
    const addClientForm = document.getElementById('add-client-form');
    const addPaymentForm = document.getElementById('add-payment-form');
    const addExpenseForm = document.getElementById('add-expense-form');
    const editClientForm = document.getElementById('edit-client-form');
    
    // Elementos de la UI
    const paymentClientName = document.getElementById('payment-client-name');
    const deleteConfirmMessage = document.getElementById('delete-confirm-message');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const clientDescriptionInput = document.getElementById('client-description');
    const wordCountSpan = document.getElementById('word-count');
    
    // Filtros de fecha
    const startDateInput = document.getElementById('start-date');
    const endDateInput = document.getElementById('end-date');
    const filterBtn = document.getElementById('filter-btn');
    const clearFilterBtn = document.getElementById('clear-filter-btn');

    // Tablas
    const pendingClientsTableBody = document.querySelector('#pending-clients-table tbody');
    const paidClientsTableBody = document.querySelector('#paid-clients-table tbody');
    const expensesTableBody = document.querySelector('#expenses-table tbody');
    const paymentHistoryTableBody = document.querySelector('#payment-history-table tbody');
    
    // Tarjetas de resumen
    const summaryCards = {
        porCobrar: document.querySelector('#card-por-cobrar .card-value'),
        cobrado: document.querySelector('#card-cobrado .card-value'),
        gastos: document.querySelector('#card-gastos .card-value'),
        ganancia: document.querySelector('#card-ganancia .card-value')
    };

    // --- Estado de la Aplicación ---
    let clients = [];
    let expenses = [];
    let currentClientId = null;
    let itemToDelete = { id: null, type: null }; // {id, type: 'client' | 'expense' | 'clear-paid'}
    const ITEMS_PER_PAGE = 10;
    let currentPage = { pending: 1, paid: 1, expenses: 1 };
    const MAX_WORDS = 50;

    // --- Funciones de Lógica de la Aplicación ---

    // 0. Función de formato de moneda
    const formatCurrency = (value) => new Intl.NumberFormat('es-CO', { 
        style: 'currency', 
        currency: 'COP', 
        maximumFractionDigits: 0 
    }).format(value);


    // 1. Persistencia de datos
    const saveToLocalStorage = () => {
        localStorage.setItem('clients', JSON.stringify(clients));
        localStorage.setItem('expenses', JSON.stringify(expenses));
    };

    const loadFromLocalStorage = () => {
        const storedClients = localStorage.getItem('clients');
        const storedExpenses = localStorage.getItem('expenses');
        if (storedClients) {
            clients = JSON.parse(storedClients);
        }
        if (storedExpenses) {
            expenses = JSON.parse(storedExpenses);
        }
    };

    // 2. Renderizado de UI
    const renderSummaryCards = (startDate = null, endDate = null) => {
        let filteredClients = clients;
        let filteredExpenses = expenses;

        if (startDate && endDate) {
            const start = new Date(startDate);
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999); // Incluir todo el día de fin

            // Filtrar gastos por su fecha de creación
            filteredExpenses = expenses.filter(e => {
                const expenseDate = new Date(e.date);
                return expenseDate >= start && expenseDate <= end;
            });

            // Filtrar cobros (abonos) por su fecha
            const clientPaymentsInDateRange = clients.map(client => {
                const paymentsInDate = (client.paymentHistory || [])
                    .filter(p => {
                        const paymentDate = new Date(p.date);
                        return paymentDate >= start && paymentDate <= end;
                    })
                    .reduce((sum, p) => sum + p.amount, 0);
                return paymentsInDate;
            });
            
            const totalCobrado = clientPaymentsInDateRange.reduce((sum, amount) => sum + amount, 0);
            const totalGastos = filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
            const gananciaNeta = totalCobrado - totalGastos;

            // Para "Pendiente por Cobrar", se mantiene el total general ya que no depende de un rango
            const totalPorCobrar = clients
                .filter(c => (Number(c.balance) || 0) > 0)
                .reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
            
            summaryCards.porCobrar.textContent = formatCurrency(totalPorCobrar);
            summaryCards.cobrado.textContent = formatCurrency(totalCobrado);
            summaryCards.gastos.textContent = formatCurrency(totalGastos);
            summaryCards.ganancia.textContent = formatCurrency(gananciaNeta);

        } else {
            // Lógica original sin filtro
            const totalPorCobrar = clients
                .filter(c => (Number(c.balance) || 0) > 0)
                .reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
            const totalCobrado = clients.reduce((sum, c) => sum + (Number(c.paid) || 0), 0);
            const totalGastos = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
            const gananciaNeta = totalCobrado - totalGastos;

            summaryCards.porCobrar.textContent = formatCurrency(totalPorCobrar);
            summaryCards.cobrado.textContent = formatCurrency(totalCobrado);
            summaryCards.gastos.textContent = formatCurrency(totalGastos);
            summaryCards.ganancia.textContent = formatCurrency(gananciaNeta);
        }
    };

    const renderTable = (tableBody, data, page, type) => {
        tableBody.innerHTML = '';
        const start = (page - 1) * ITEMS_PER_PAGE;
        const end = start + ITEMS_PER_PAGE;
        const paginatedData = data.slice(start, end);

        if (paginatedData.length === 0) {
            const colspan = type === 'paid' ? 4 : (type === 'expenses' ? 4 : 7);
            tableBody.innerHTML = `<tr><td colspan="${colspan}" style="text-align: center; color: var(--text-secondary);">No hay registros.</td></tr>`;
            return;
        }

        paginatedData.forEach(item => {
            const row = document.createElement('tr');
            if (type === 'pending') {
                row.innerHTML = `
                    <td data-label="Nombre">${item.name}</td>
                    <td data-label="Celular">${item.phone}</td>
                    <td data-label="Valor Total">${formatCurrency(Number(item.totalValue) || 0)}</td>
                    <td data-label="Abonado">${formatCurrency(Number(item.paid) || 0)}</td>
                    <td data-label="Saldo Pendiente">${formatCurrency(Number(item.balance) || 0)}</td>
                    <td data-label="Último Abono">${item.lastPayment ? new Date(item.lastPayment).toLocaleDateString() : 'N/A'}</td>
                    <td data-label="Acciones" class="table-actions">
                        <button class="pay-btn" data-id="${item.id}" title="Registrar Abono"><i class="ri-coins-line"></i></button>
                        <button class="edit-btn" data-id="${item.id}" title="Editar"><i class="ri-pencil-line"></i></button>
                        <button class="delete-btn" data-id="${item.id}" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
                    </td>
                `;
            } else if (type === 'paid') {
                row.innerHTML = `
                    <td data-label="Nombre">${item.name}</td>
                    <td data-label="Celular">${item.phone}</td>
                    <td data-label="Valor Total">${formatCurrency(Number(item.totalValue) || 0)}</td>
                    <td data-label="Fecha de Cancelación">${item.paidDate ? new Date(item.paidDate).toLocaleDateString() : 'N/A'}</td>
                `;
            } else if (type === 'expenses') {
                row.innerHTML = `
                    <td data-label="Fecha">${new Date(item.date).toLocaleDateString()}</td>
                    <td data-label="Descripción">${item.description}</td>
                    <td data-label="Monto">${formatCurrency(Number(item.amount) || 0)}</td>
                    <td data-label="Acciones" class="table-actions">
                        <button class="delete-expense-btn" data-id="${item.id}" title="Eliminar"><i class="ri-delete-bin-line"></i></button>
                    </td>
                `;
            }
            tableBody.appendChild(row);
        });
        
        setupPagination(data, page, type);
    };
    
    const setupPagination = (data, page, type) => {
        const paginationContainer = document.getElementById(`${type}-pagination`);
        paginationContainer.innerHTML = '';
        const totalPages = Math.ceil(data.length / ITEMS_PER_PAGE);
        
        if (totalPages > 1) {
            for (let i = 1; i <= totalPages; i++) {
                const btn = document.createElement('button');
                btn.textContent = i;
                if (i === page) btn.classList.add('active');
                btn.addEventListener('click', () => {
                    currentPage[type] = i;
                    renderAllData();
                });
                paginationContainer.appendChild(btn);
            }
        }
    };
    
    const renderAllData = () => {
        const pendingClients = clients.filter(c => (Number(c.balance) || 0) > 0);
        const paidClients = clients.filter(c => (Number(c.balance) || 0) <= 0);
        
        renderSummaryCards();
        renderTable(pendingClientsTableBody, pendingClients, currentPage.pending, 'pending');
        renderTable(paidClientsTableBody, paidClients, currentPage.paid, 'paid');
        renderTable(expensesTableBody, expenses, currentPage.expenses, 'expenses');
    };

    // 3. Manejo de Modales
    const openModal = (modal) => {
        document.querySelectorAll('.modal-content').forEach(m => m.style.display = 'none');
        modalContainer.style.display = 'flex';
        modal.style.display = 'block';
    };

    const closeModal = () => {
        modalContainer.style.display = 'none';
        const activeModal = modalContainer.querySelector('.modal-content[style*="block"]');
        if (activeModal) activeModal.style.display = 'none';
    };

    // 4. Manejo de Eventos
    
    // Navegación
    menuToggle.addEventListener('click', () => {
        navList.classList.toggle('active');
    });

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            sections.forEach(s => s.classList.toggle('active-section', s.id === targetId));
            navLinks.forEach(l => l.classList.toggle('active', l === link));
            navList.classList.remove('active'); // Cierra el menú móvil al hacer clic
        });
    });
    
    // Cierre de modales
    closeButtons.forEach(btn => btn.addEventListener('click', closeModal));
    cancelDeleteBtn.addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
        if (e.target === modalContainer) closeModal();
    });

    // Apertura de modales
    addClientBtn.addEventListener('click', () => {
        addClientForm.reset();
        wordCountSpan.textContent = '0';
        openModal(addClientModal);
    });
    addExpenseBtn.addEventListener('click', () => {
        addExpenseForm.reset();
        openModal(addExpenseModal);
    });
     clearPaidClientsBtn.addEventListener('click', () => {
        itemToDelete = { id: null, type: 'clear-paid' };
        deleteConfirmMessage.textContent = '¿Estás seguro de que quieres eliminar TODOS los registros de clientes en Paz y Salvo? Esta acción es irreversible.';
        openModal(deleteConfirmModal);
    });
    
    // Contador de palabras para descripción
    clientDescriptionInput.addEventListener('input', () => {
        const text = clientDescriptionInput.value.trim();
        const words = text.split(/\s+/).filter(word => word.length > 0);
        let wordCount = words.length;

        if (wordCount > MAX_WORDS) {
            const truncatedWords = words.slice(0, MAX_WORDS);
            clientDescriptionInput.value = truncatedWords.join(' ');
            wordCount = MAX_WORDS;
        }
        wordCountSpan.textContent = wordCount;
    });

    // Formularios
    addClientForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const newClient = {
            id: Date.now(),
            name: document.getElementById('client-name').value.trim(),
            phone: document.getElementById('client-phone').value.trim(),
            totalValue: parseFloat(document.getElementById('client-total-value').value),
            description: document.getElementById('client-description').value.trim(),
            paid: 0,
            paymentHistory: []
        };
        newClient.balance = newClient.totalValue;
        
        clients.unshift(newClient);
        saveToLocalStorage();
        renderAllData();
        closeModal();
    });
    
    addPaymentForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const amount = parseFloat(document.getElementById('payment-amount').value);
        const client = clients.find(c => c.id === currentClientId);

        if (client && !isNaN(amount) && amount > 0) {
            client.paid += amount;
            client.balance = client.totalValue - client.paid;
            client.lastPayment = new Date().toISOString();
            
            if (!client.paymentHistory) client.paymentHistory = [];
            client.paymentHistory.push({ date: new Date().toISOString(), amount });

            if (client.balance <= 0) {
                client.balance = 0;
                client.paidDate = new Date().toISOString();
            }
            
            saveToLocalStorage();
            renderAllData();
            closeModal();
        }
    });

    addExpenseForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const newExpense = {
            id: Date.now(),
            date: new Date().toISOString(),
            description: document.getElementById('expense-description').value.trim(),
            amount: parseFloat(document.getElementById('expense-amount').value)
        };
        expenses.unshift(newExpense);
        saveToLocalStorage();
        renderAllData();
        closeModal();
    });
    
    editClientForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const client = clients.find(c => c.id === currentClientId);
        if (client) {
            client.name = document.getElementById('edit-client-name').value.trim();
            client.phone = document.getElementById('edit-client-phone').value.trim();
            client.totalValue = parseFloat(document.getElementById('edit-client-total-value').value);
            
            client.balance = client.totalValue - client.paid;
            if (client.balance <= 0) {
                client.balance = 0;
                if (!client.paidDate) client.paidDate = new Date().toISOString();
            }
            
            saveToLocalStorage();
            renderAllData();
            closeModal();
        }
    });

    confirmDeleteBtn.addEventListener('click', () => {
        if (itemToDelete.type === 'client') {
            clients = clients.filter(c => c.id !== itemToDelete.id);
        } else if (itemToDelete.type === 'expense') {
            expenses = expenses.filter(exp => exp.id !== itemToDelete.id);
        } else if (itemToDelete.type === 'clear-paid') {
            clients = clients.filter(c => c.balance > 0);
        }
        saveToLocalStorage();
        renderAllData();
        closeModal();
        itemToDelete = { id: null, type: null };
    });

    // Eventos de Filtro
    filterBtn.addEventListener('click', () => {
        const startDate = startDateInput.value;
        const endDate = endDateInput.value;
        if (startDate && endDate) {
            renderSummaryCards(startDate, endDate);
        } else {
            alert('Por favor, selecciona un rango de fechas válido.');
        }
    });

    clearFilterBtn.addEventListener('click', () => {
        startDateInput.value = '';
        endDateInput.value = '';
        renderSummaryCards();
    });


    // Delegación de eventos para botones de tabla
    document.addEventListener('click', (e) => {
        const payBtn = e.target.closest('.pay-btn');
        const editBtn = e.target.closest('.edit-btn');
        const deleteClientBtn = e.target.closest('.delete-btn');
        const deleteExpenseBtn = e.target.closest('.delete-expense-btn');

        if (payBtn) {
            currentClientId = parseInt(payBtn.dataset.id);
            const client = clients.find(c => c.id === currentClientId);
            if (client) {
                paymentClientName.textContent = client.name;
                addPaymentForm.reset();
                openModal(addPaymentModal);
            }
        } else if (editBtn) {
            currentClientId = parseInt(editBtn.dataset.id);
            const client = clients.find(c => c.id === currentClientId);
            if (client) {
                document.getElementById('edit-client-name').value = client.name;
                document.getElementById('edit-client-phone').value = client.phone;
                document.getElementById('edit-client-total-value').value = client.totalValue;
                
                const descriptionP = document.getElementById('edit-client-description');
                descriptionP.textContent = client.description || 'No hay descripción disponible.';

                paymentHistoryTableBody.innerHTML = '';
                if (client.paymentHistory && client.paymentHistory.length > 0) {
                    let cumulativePaid = 0;
                    client.paymentHistory.forEach(payment => {
                        cumulativePaid += payment.amount;
                        const remainingBalance = client.totalValue - cumulativePaid;
                        const row = `
                            <tr>
                                <td data-label="Fecha">${new Date(payment.date).toLocaleDateString()}</td>
                                <td data-label="Monto">${formatCurrency(Number(payment.amount) || 0)}</td>
                                <td data-label="Saldo Restante">${formatCurrency(remainingBalance)}</td>
                            </tr>`;
                        paymentHistoryTableBody.innerHTML += row;
                    });
                } else {
                    paymentHistoryTableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No hay abonos registrados.</td></tr>';
                }
                openModal(editClientModal);
            }
        } else if (deleteClientBtn) {
            itemToDelete = { id: parseInt(deleteClientBtn.dataset.id), type: 'client' };
            deleteConfirmMessage.textContent = '¿Estás seguro de que quieres eliminar este cliente? Esta acción es irreversible.';
            openModal(deleteConfirmModal);
        } else if (deleteExpenseBtn) {
            itemToDelete = { id: parseInt(deleteExpenseBtn.dataset.id), type: 'expense' };
            deleteConfirmMessage.textContent = '¿Estás seguro de que quieres eliminar este gasto? Esta acción es irreversible.';
            openModal(deleteConfirmModal);
        }
    });

    // 5. Exportar e Importar (Sin cambios)
    exportExcelBtn.addEventListener('click', () => {
        const wb = XLSX.utils.book_new();
        const pendingClients = clients.filter(c => c.balance > 0).map(c => ({
            Nombre: c.name, Celular: c.phone, 'Valor Total': c.totalValue,
            Abonado: c.paid, 'Saldo Pendiente': c.balance,
            'Último Abono': c.lastPayment ? new Date(c.lastPayment).toLocaleDateString() : 'N/A'
        }));
        const paidClients = clients.filter(c => c.balance <= 0).map(c => ({
            Nombre: c.name, Celular: c.phone, 'Valor Total': c.totalValue,
            'Fecha de Cancelación': c.paidDate ? new Date(c.paidDate).toLocaleDateString() : 'N/A'
        }));
        const expenseData = expenses.map(e => ({
            Fecha: new Date(e.date).toLocaleDateString(), Descripción: e.description, Monto: e.amount
        }));

        if (pendingClients.length > 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pendingClients), 'Clientes Pendientes');
        if (paidClients.length > 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paidClients), 'Clientes Paz y Salvo');
        if (expenseData.length > 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expenseData), 'Gastos');
        
        XLSX.writeFile(wb, 'Contabilidad_Respaldo.xlsx');
    });

    importExcelInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array', cellDates:true });
                let importedClients = [], importedExpenses = [];

                const processSheet = (sheetName, type) => {
                    const sheet = workbook.Sheets[sheetName];
                    if (!sheet) return;
                    const json = XLSX.utils.sheet_to_json(sheet);
                    json.forEach(row => {
                        if (type === 'pending') {
                            const total = parseFloat(row['Valor Total']) || 0;
                            const paid = parseFloat(row.Abonado) || 0;
                            importedClients.push({
                                id: Date.now() + Math.random(), name: row.Nombre, phone: row.Celular,
                                totalValue: total, paid: paid, balance: total - paid,
                                lastPayment: row['Último Abono'] instanceof Date ? row['Último Abono'].toISOString() : null,
                                paymentHistory: [], description: ''
                            });
                        } else if (type === 'paid') {
                             const total = parseFloat(row['Valor Total']) || 0;
                            importedClients.push({
                                id: Date.now() + Math.random(), name: row.Nombre, phone: row.Celular,
                                totalValue: total, paid: total, balance: 0,
                                paidDate: row['Fecha de Cancelación'] instanceof Date ? row['Fecha de Cancelación'].toISOString() : new Date().toISOString(),
                                lastPayment: row['Fecha de Cancelación'] instanceof Date ? row['Fecha de Cancelación'].toISOString() : new Date().toISOString(),
                                paymentHistory: [], description: ''
                            });
                        } else if (type === 'expense') {
                            importedExpenses.push({
                                id: Date.now() + Math.random(),
                                date: row.Fecha instanceof Date ? row.Fecha.toISOString() : new Date().toISOString(),
                                description: row.Descripción, amount: parseFloat(row.Monto) || 0
                            });
                        }
                    });
                };
                
                processSheet('Clientes Pendientes', 'pending');
                processSheet('Clientes Paz y Salvo', 'paid');
                processSheet('Gastos', 'expense');

                if (importedClients.length > 0 || importedExpenses.length > 0) {
                    clients = importedClients;
                    expenses = importedExpenses;
                    saveToLocalStorage();
                    renderAllData();
                    alert('Datos importados exitosamente.');
                } else {
                    alert('No se encontraron datos válidos para importar.');
                }
            } catch (error) {
                console.error("Error al importar:", error);
                alert("Ocurrió un error. Asegúrate de que el formato del archivo Excel sea correcto.");
            }
        };
        reader.readAsArrayBuffer(file);
        importExcelInput.value = '';
    });


    // --- Inicialización ---
    loadFromLocalStorage();
    renderAllData();
    sections.forEach(s => s.classList.toggle('active-section', s.id === 'inicio'));
    navLinks.forEach(l => l.classList.toggle('active', l.getAttribute('href') === '#inicio'));
});
