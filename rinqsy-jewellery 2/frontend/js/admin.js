const form = document.querySelector('#admin-login');
const statuses = [
    'New Order',
    'Order Confirmed',
    'Processing',
    'Shipped',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
    'Returned'
];

form?.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));

    try {
        const result = await api('/api/auth/admin-login', null, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        localStorage.setItem('rinqsy-admin-token', result.token);
        document.querySelector('#admin-message').textContent = 'Signed in.';
        document.querySelector('#admin-panel').hidden = false;
        await Promise.all([loadOrders(result.token), loadInventory(result.token)]);
    } catch (error) {
        document.querySelector('#admin-message').textContent = error.message;
    }
});

async function api(url, token, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(url, { ...options, headers });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'The request could not be completed.');
    return result;
}

function createDetail(label, value, href) {
    const detail = document.createElement('p');
    const heading = document.createElement('strong');
    heading.textContent = `${label}: `;
    detail.append(heading);

    if (href) {
        const link = document.createElement('a');
        link.href = href;
        link.textContent = value || 'Not provided';
        detail.append(link);
    } else {
        detail.append(document.createTextNode(value || 'Not provided'));
    }
    return detail;
}

function renderOrder(order, token) {
    const card = document.createElement('article');
    card.className = 'admin-order';
    const heading = document.createElement('h3');
    heading.textContent = `${order.orderNumber} — Rs. ${Number(order.total).toLocaleString('en-PK')}`;
    card.append(heading);

    const details = document.createElement('div');
    details.className = 'admin-order-details';
    details.append(
        createDetail('Customer', order.name),
        createDetail('Email', order.email, `mailto:${encodeURIComponent(order.email || '')}`),
        createDetail('Phone', order.phone, `tel:${order.phone || ''}`),
        createDetail('Delivery address', [order.address, order.city, order.province, order.postalCode].filter(Boolean).join(', ')),
        createDetail('Status', order.status),
        createDetail('Placed', order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Not available')
    );
    card.append(details);

    const statusForm = document.createElement('form');
    statusForm.className = 'admin-stock-form';
    const statusLabel = document.createElement('label');
    statusLabel.textContent = 'Update order status';
    const statusSelect = document.createElement('select');
    statusSelect.setAttribute('aria-label', `Status for ${order.orderNumber}`);
    for (const status of statuses) {
        const option = document.createElement('option');
        option.value = status;
        option.textContent = status;
        option.selected = status === order.status;
        statusSelect.append(option);
    }
    if (order.status === 'Cancelled') statusSelect.disabled = true;
    statusLabel.append(statusSelect);
    const statusButton = document.createElement('button');
    statusButton.className = 'btn btn-gold';
    statusButton.textContent = 'Save status';
    statusButton.disabled = order.status === 'Cancelled';
    statusForm.append(statusLabel, statusButton);
    const statusMessage = document.createElement('span');
    statusMessage.setAttribute('aria-live', 'polite');
    statusForm.addEventListener('submit', async event => {
        event.preventDefault();
        statusButton.disabled = true;
        try {
            await api(`/api/orders/${encodeURIComponent(order._id)}/status`, token, {
                method: 'PATCH',
                body: JSON.stringify({ status: statusSelect.value })
            });
            await loadOrders(token);
        } catch (error) {
            statusButton.disabled = false;
            statusMessage.textContent = error.message;
        }
    });
    card.append(statusForm, statusMessage);

    const itemsHeading = document.createElement('h4');
    itemsHeading.textContent = 'Items';
    card.append(itemsHeading);
    const items = document.createElement('ul');
    for (const item of order.items || []) {
        const listItem = document.createElement('li');
        listItem.textContent = `${item.name} × ${item.quantity} — Rs. ${(item.price * item.quantity).toLocaleString('en-PK')}`;
        if (order.status === 'Returned' && order.inventoryDeducted) {
            const inspected = item.inspectedReturnQuantity || 0;
            const remaining = item.quantity - inspected;
            const inspection = document.createElement('form');
            inspection.className = 'admin-stock-form';
            const quantity = document.createElement('input');
            quantity.type = 'number';
            quantity.min = '1';
            quantity.max = String(remaining);
            quantity.value = remaining > 0 ? '1' : '0';
            quantity.required = true;
            quantity.disabled = remaining < 1;
            quantity.setAttribute('aria-label', `Returned quantity for ${item.name}`);
            const condition = document.createElement('select');
            condition.setAttribute('aria-label', `Condition for ${item.name}`);
            condition.add(new Option('Usable — restock', 'usable'));
            condition.add(new Option('Damaged — do not restock', 'damaged'));
            const inspectButton = document.createElement('button');
            inspectButton.className = 'btn';
            inspectButton.textContent = 'Record inspection';
            inspectButton.disabled = remaining < 1;
            inspection.append(quantity, condition, inspectButton);
            const inspectionStatus = document.createElement('span');
            inspectionStatus.setAttribute('aria-live', 'polite');
            inspection.addEventListener('submit', async event => {
                event.preventDefault();
                inspectButton.disabled = true;
                try {
                    await api(`/api/orders/${encodeURIComponent(order._id)}/returns/inspect`, token, {
                        method: 'POST',
                        body: JSON.stringify({
                            itemId: item._id,
                            quantity: Number(quantity.value),
                            condition: condition.value
                        })
                    });
                    await loadOrders(token);
                    await loadInventory(token);
                } catch (error) {
                    inspectionStatus.textContent = error.message;
                    inspectButton.disabled = false;
                }
            });
            listItem.append(
                document.createElement('br'),
                document.createTextNode(`Inspected: ${inspected}/${item.quantity}; restocked: ${item.restockedQuantity || 0}; damaged: ${item.damagedReturnQuantity || 0}`),
                inspection,
                inspectionStatus
            );
        }
        items.append(listItem);
    }
    card.append(items);
    if (order.notes) card.append(createDetail('Order notes', order.notes));
    if (order.inventoryRestorationStartedAt && !order.inventoryRestoredAt) {
        card.append(createDetail('Inventory warning', 'Cancellation inventory restoration needs administrator review.'));
    }
    return card;
}

async function loadOrders(token) {
    const orders = document.querySelector('#admin-orders');
    orders.replaceChildren();
    try {
        const result = await api('/api/orders/admin', token);
        if (!result.length) {
            orders.textContent = 'No orders yet.';
            return;
        }
        orders.append(...result.map(order => renderOrder(order, token)));
    } catch (error) {
        orders.textContent = error.message;
    }
}

async function loadInventory(token) {
    const inventory = document.querySelector('#admin-inventory');
    inventory.replaceChildren();
    try {
        const products = await api('/api/products/admin', token);
        for (const product of products) {
            const row = document.createElement('form');
            row.className = 'admin-inventory-row admin-stock-form';
            const name = document.createElement('strong');
            name.textContent = product.name;
            const stockLabel = document.createElement('label');
            stockLabel.textContent = 'Available stock';
            const stock = document.createElement('input');
            stock.type = 'number';
            stock.min = '0';
            stock.step = '1';
            stock.value = String(product.stock);
            stock.required = true;
            stockLabel.append(stock);
            const button = document.createElement('button');
            button.className = 'btn btn-gold';
            button.textContent = 'Save stock';
            const message = document.createElement('span');
            message.setAttribute('aria-live', 'polite');
            row.append(name, stockLabel, button, message);
            row.addEventListener('submit', async event => {
                event.preventDefault();
                button.disabled = true;
                try {
                    const updated = await api(`/api/products/${encodeURIComponent(product.id)}/stock`, token, {
                        method: 'PATCH',
                        body: JSON.stringify({ stock: Number(stock.value) })
                    });
                    stock.value = String(updated.stock);
                    message.textContent = 'Saved.';
                } catch (error) {
                    message.textContent = error.message;
                } finally {
                    button.disabled = false;
                }
            });
            inventory.append(row);
        }
    } catch (error) {
        inventory.textContent = error.message;
    }
}
