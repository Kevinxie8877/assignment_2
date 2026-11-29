let productList = [];
let transaction = [];

function addProduct(name) {
    let count = 0;
    for(let i in productList) {
        if(productList[i].name == name) {
            count++;
            break;
        }
    }
    if(count <= 0) {
        productList.push({name:name, price:null});
    }
    //console.log(productList);
    
    //
    renderProductSelect();
}

function addPrice(name, price) {
    productList.forEach((item) => {
        if(item.name == name) {
            item.price = price;
        }
    });
    renderProductSelectAndPrice();
    //console.log(productList);
}

function getProductInfo(name) {
    return productList.find((item) => item.name === name);
}

function addToCart(name, unit) {
    let exist = false;
    transaction.forEach((item)=> {
        if(item.name == name) {
            item.unit = unit; // item.unit += unit
            exist = true;
        }
    });
    if(!exist) {
        transaction.push({name:name, unit:unit});
    }
    console.log(transaction);
}

function createNewTransaction() {
    transaction = [];
    //renderProductSelectAndPrice();
    document.getElementById('receipt-table-list').innerHTML = '';
}

function renderProductSelectAndPrice() {
    let selectEl = document.getElementById('checkout-product-select');
    selectEl.innerHTML = '';
    const fragment = document.createDocumentFragment();
    productList.forEach((item) => {
        if(item.name != '' && item.price != null) {
            const option = document.createElement('option');
            option.value = item.name;
            option.textContent = item.name+' $'+item.price+'/unit';
            fragment.appendChild(option);
        }
    })
    selectEl.appendChild(fragment); 
}

function renderProductSelect() {
    let selectEl = document.getElementById('product-select');
    selectEl.innerHTML = '';
    if(productList.length > 0) {
        const fragment = document.createDocumentFragment();
        for(let i in productList) {
            const option = document.createElement('option');
            option.value = productList[i].name;
            option.textContent = productList[i].name;

            fragment.appendChild(option);
        }
        selectEl.appendChild(fragment);
    }
}

function createNumberButton() {
    let buttons = document.getElementById('number-button');
    let unit = document.getElementById('product-unit');
    for(let i=1; i<=9; i++) {
        const btn = document.createElement('button');

        btn.type = 'button';
        btn.textContent = i;
        btn.className = 'btn-number'; // btn.classList.add('btn', 'btn-reset')

        btn.addEventListener('click', () => {
            unit.value = i;
        });

        buttons.appendChild(btn);
    }
}

function pay() {
    const now = new Date();
    const date = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
    let table = `<tr><td colspan="4">Date: ${date} <br />Time: ${time}</td></tr>`;
    let totalPrice = 0;
    table += '<tr><td>Product</td><td>$/unit</td><td>Unit(s)</td><td>Price</td></tr>';
    transaction.forEach((item) => {
        let productInfo = getProductInfo(item.name);
        let price = productInfo.price * item.unit;
        totalPrice += price;
        table += `<tr><td>${item.name}</td><td>${productInfo.price}</td><td>${item.unit}</td><td>${price}</td></tr>`;
    });
    let taxes = totalPrice * 0.05;
    table += `<tr><td colspan="4">Total Price: ${totalPrice.toFixed(2)}</td></tr>`;
    table += `<tr><td colspan="4">Taxes: ${taxes.toFixed(2)}</td></tr>`;
    table += `<tr><td colspan="4">Amount Due: ${(totalPrice+taxes).toFixed(2)}</td></tr>`;
    //alert(table);
    document.getElementById('receipt-table-list').innerHTML = table;

}

// load event
document.addEventListener('DOMContentLoaded', () => {
    createNumberButton();
    //add
    document.getElementById('add-product').addEventListener('click', () => {
        let name = document.getElementById('product-name');
        addProduct(name.value);
        name.value = '';
    });

    // price
    document.getElementById('add-price').addEventListener('click', () => {
        let price = document.getElementById('product-price');
        let name = document.getElementById('product-select');
        addPrice(name.value, price.value);
        price.value = '';
    })

    // add to cart
    document.getElementById('add-to-cart').addEventListener('click', () => {
        let name = document.getElementById('checkout-product-select');
        let unit = document.getElementById('product-unit');
        addToCart(name.value, unit.value);
        unit.value = '';
    });

    // new-transaction
    document.getElementById('new-transaction').addEventListener('click', () => {
        createNewTransaction();
    });

    // pay
    document.getElementById('pay').addEventListener('click', () => {
        pay();
    });
});