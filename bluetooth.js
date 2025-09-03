class BluetoothDataReader {
    constructor() {
        this.device = null;
        this.server = null;
        this.service = null;
        this.characteristic = null;
        this.isReading = false;
        this.dataArray = [];
        this.services = new Map();
        this.characteristics = new Map();
        this.customServices = new Set(); // 存储用户添加的自定义服务UUID
        this.realtimeSaveEnabled = true; // 实时保存开关
        this.realtimeData = []; // 存储实时保存的UTF-8数据
        
        this.initializeUI();
        this.checkBluetoothSupport();
    }

    // 检查浏览器是否支持Web Bluetooth API
    checkBluetoothSupport() {
        if (!navigator.bluetooth) {
            this.log('错误: 此浏览器不支持Web Bluetooth API', 'error');
            this.log('请使用Chrome、Edge或其他支持的浏览器', 'warning');
            document.getElementById('connectBtn').disabled = true;
            return false;
        }
        this.log('Web Bluetooth API 支持检测通过', 'success');
        return true;
    }

    // 初始化UI事件监听器
    initializeUI() {
        document.getElementById('connectBtn').addEventListener('click', () => this.connectDevice());
        document.getElementById('disconnectBtn').addEventListener('click', () => this.disconnectDevice());
        document.getElementById('startReadingBtn').addEventListener('click', () => this.startReading());
        document.getElementById('stopReadingBtn').addEventListener('click', () => this.stopReading());
        document.getElementById('clearDataBtn').addEventListener('click', () => this.clearData());
        document.getElementById('saveJsonBtn').addEventListener('click', () => this.saveAsJSON());
        document.getElementById('saveCsvBtn').addEventListener('click', () => this.saveAsCSV());
        document.getElementById('clearLogBtn').addEventListener('click', () => this.clearLog());
        
        document.getElementById('serviceSelect').addEventListener('change', (e) => this.onServiceChange(e));
        document.getElementById('characteristicSelect').addEventListener('change', (e) => this.onCharacteristicChange(e));
        
        // 配置面板事件监听器
        document.getElementById('addServiceBtn').addEventListener('click', () => this.addCustomService());
        document.getElementById('customServiceInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.addCustomService();
            }
        });
        
        // 实时保存开关事件监听器
        document.getElementById('realtimeSaveToggle').addEventListener('change', (e) => {
            this.realtimeSaveEnabled = e.target.checked;
            this.log(`实时保存已${this.realtimeSaveEnabled ? '启用' : '禁用'}`, 'info');
        });
    }

    // 连接蓝牙设备
    async connectDevice(additionalServices = []) {
        try {
            this.updateConnectionStatus('connecting', '正在连接...');
            this.log('开始搜索蓝牙设备...', 'info');

            // 扩展的服务UUID列表，包含更多常见服务
            const commonServices = [
                // 标准服务
                'battery_service',
                'heart_rate',
                'device_information',
                'generic_access',
                'generic_attribute',
                'current_time',
                'cycling_power',
                'cycling_speed_and_cadence',
                'environmental_sensing',
                'glucose',
                'health_thermometer',
                'human_interface_device',
                'immediate_alert',
                'link_loss',
                'location_and_navigation',
                'next_dst_change',
                'phone_alert_status',
                'pulse_oximeter',
                'reference_time_update',
                'running_speed_and_cadence',
                'scan_parameters',
                'tx_power',
                'user_data',
                'weight_scale',
                // 16位UUID格式
                0x180F, // Battery Service
                0x180D, // Heart Rate
                0x180A, // Device Information
                0x1800, // Generic Access
                0x1801, // Generic Attribute
                0x1805, // Current Time
                0x1818, // Cycling Power
                0x1816, // Cycling Speed and Cadence
                0x181A, // Environmental Sensing
                0x1808, // Glucose
                0x1809, // Health Thermometer
                0x1812, // Human Interface Device
                0x1802, // Immediate Alert
                0x1803, // Link Loss
                0x1819, // Location and Navigation
                0x1807, // Next DST Change
                0x180E, // Phone Alert Status
                0x1822, // Pulse Oximeter
                0x1806, // Reference Time Update
                0x1814, // Running Speed and Cadence
                0x1813, // Scan Parameters
                0x1804, // Tx Power
                0x181C, // User Data
                0x181D  // Weight Scale
            ];

            // 合并自定义服务UUID
            const allServices = [...commonServices, ...Array.from(this.customServices), ...additionalServices];

            // 请求蓝牙设备
            this.device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: allServices
            });

            this.log(`发现设备: ${this.device.name || '未知设备'}`, 'success');
            
            // 监听设备断开事件
            this.device.addEventListener('gattserverdisconnected', () => {
                this.onDeviceDisconnected();
            });

            // 连接到GATT服务器
            this.server = await this.device.gatt.connect();
            this.log('已连接到GATT服务器', 'success');

            // 更新UI状态
            this.updateConnectionStatus('connected', '已连接');
            this.updateDeviceInfo();
            
            // 获取可用服务
            await this.discoverServices();
            
            document.getElementById('connectBtn').disabled = true;
            document.getElementById('disconnectBtn').disabled = false;
            document.getElementById('servicePanel').style.display = 'block';

        } catch (error) {
            this.log(`连接失败: ${error.message}`, 'error');
            this.updateConnectionStatus('disconnected', '连接失败');
        }
    }

    // 断开蓝牙设备连接
    async disconnectDevice() {
        try {
            if (this.isReading) {
                await this.stopReading();
            }

            if (this.device && this.device.gatt.connected) {
                await this.device.gatt.disconnect();
            }

            this.onDeviceDisconnected();
            this.log('设备已断开连接', 'info');

        } catch (error) {
            this.log(`断开连接时出错: ${error.message}`, 'error');
        }
    }

    // 设备断开连接时的处理
    onDeviceDisconnected() {
        this.device = null;
        this.server = null;
        this.service = null;
        this.characteristic = null;
        this.isReading = false;
        
        this.updateConnectionStatus('disconnected', '未连接');
        this.clearDeviceInfo();
        
        document.getElementById('connectBtn').disabled = false;
        document.getElementById('disconnectBtn').disabled = true;
        document.getElementById('startReadingBtn').disabled = true;
        document.getElementById('stopReadingBtn').disabled = true;
        document.getElementById('servicePanel').style.display = 'none';
        
        this.clearServiceSelects();
    }

    // 发现可用服务
    async discoverServices() {
        try {
            this.log('正在发现服务...', 'info');
            
            // 首先尝试获取所有主要服务
            let services = [];
            try {
                services = await this.server.getPrimaryServices();
            } catch (error) {
                this.log(`获取所有服务失败: ${error.message}`, 'warning');
                this.log('尝试逐个获取已知服务...', 'info');
                
                // 如果获取所有服务失败，尝试逐个获取已知服务
                const knownServiceUuids = [
                    'battery_service', 'heart_rate', 'device_information',
                    'generic_access', 'generic_attribute', 'environmental_sensing',
                    '0000180f-0000-1000-8000-00805f9b34fb', // Battery Service
                    '0000180d-0000-1000-8000-00805f9b34fb', // Heart Rate
                    '0000180a-0000-1000-8000-00805f9b34fb', // Device Information
                    '00001800-0000-1000-8000-00805f9b34fb', // Generic Access
                    '00001801-0000-1000-8000-00805f9b34fb'  // Generic Attribute
                ];
                
                for (const uuid of knownServiceUuids) {
                    try {
                        const service = await this.server.getPrimaryService(uuid);
                        services.push(service);
                        this.log(`成功获取服务: ${uuid}`, 'success');
                    } catch (e) {
                        // 忽略不存在的服务
                    }
                }
            }
            
            this.services.clear();
            const serviceSelect = document.getElementById('serviceSelect');
            serviceSelect.innerHTML = '<option value="">请选择服务...</option>';

            if (services.length === 0) {
                this.log('未发现任何服务，这可能是因为：', 'warning');
                this.log('1. 设备需要配对或认证', 'warning');
                this.log('2. 设备使用自定义服务UUID', 'warning');
                this.log('3. 设备当前不可用', 'warning');
                
                // 添加手动输入选项
                const manualOption = document.createElement('option');
                manualOption.value = 'manual';
                manualOption.textContent = '手动输入服务UUID...';
                serviceSelect.appendChild(manualOption);
                
                return;
            }

            for (const service of services) {
                const serviceUuid = service.uuid;
                const serviceName = this.getServiceName(serviceUuid);
                
                this.services.set(serviceUuid, service);
                
                const option = document.createElement('option');
                option.value = serviceUuid;
                option.textContent = `${serviceName} (${serviceUuid})`;
                serviceSelect.appendChild(option);
                
                this.log(`发现服务: ${serviceName} (${serviceUuid})`, 'info');
            }
            
            // 添加手动输入选项
            const manualOption = document.createElement('option');
            manualOption.value = 'manual';
            manualOption.textContent = '手动输入服务UUID...';
            serviceSelect.appendChild(manualOption);

        } catch (error) {
            this.log(`发现服务时出错: ${error.message}`, 'error');
            this.log('请尝试重新连接设备或检查设备状态', 'warning');
        }
    }

    // 服务选择变化处理
    async onServiceChange(event) {
        const serviceUuid = event.target.value;
        const characteristicSelect = document.getElementById('characteristicSelect');
        
        characteristicSelect.innerHTML = '<option value="">请选择特征...</option>';
        this.characteristics.clear();

        if (!serviceUuid) return;

        // 处理手动输入服务UUID
        if (serviceUuid === 'manual') {
            const customUuid = prompt('请输入服务UUID（例如：0000180f-0000-1000-8000-00805f9b34fb）:');
            if (!customUuid) {
                event.target.value = '';
                return;
            }
            
            try {
                this.log(`尝试连接自定义服务: ${customUuid}`, 'info');
                
                // 首先尝试直接获取服务
                let service;
                try {
                    service = await this.server.getPrimaryService(customUuid);
                } catch (error) {
                    if (error.message.includes('not allowed to access') || error.message.includes('optionalServices')) {
                        this.log('需要重新连接设备以获得自定义服务访问权限', 'warning');
                        this.log('正在断开当前连接...', 'info');
                        
                        // 添加自定义服务到列表
                        this.customServices.add(customUuid);
                        
                        // 断开当前连接
                        if (this.device && this.device.gatt.connected) {
                            await this.device.gatt.disconnect();
                        }
                        
                        // 重新连接设备，包含新的服务UUID
                        this.log('重新连接设备以获得服务访问权限...', 'info');
                        await this.connectDevice();
                        
                        // 重新获取服务
                        service = await this.server.getPrimaryService(customUuid);
                    } else {
                        throw error;
                    }
                }
                
                this.services.set(customUuid, service);
                this.service = service;
                
                // 更新选择框显示自定义服务
                const option = document.createElement('option');
                option.value = customUuid;
                option.textContent = `自定义服务 (${customUuid})`;
                option.selected = true;
                event.target.insertBefore(option, event.target.lastElementChild);
                
                this.log(`成功连接自定义服务: ${customUuid}`, 'success');
            } catch (error) {
                this.log(`连接自定义服务失败: ${error.message}`, 'error');
                this.customServices.delete(customUuid); // 移除失败的服务UUID
                event.target.value = '';
                return;
            }
        } else {
            this.service = this.services.get(serviceUuid);
        }

        try {
            this.log(`正在获取服务 ${serviceUuid} 的特征...`, 'info');
            const characteristics = await this.service.getCharacteristics();

            if (characteristics.length === 0) {
                this.log('此服务没有可用的特征', 'warning');
                // 添加手动输入特征选项
                const manualCharOption = document.createElement('option');
                manualCharOption.value = 'manual';
                manualCharOption.textContent = '手动输入特征UUID...';
                characteristicSelect.appendChild(manualCharOption);
                return;
            }

            for (const characteristic of characteristics) {
                const charUuid = characteristic.uuid;
                const charName = this.getCharacteristicName(charUuid);
                
                this.characteristics.set(charUuid, characteristic);
                
                const option = document.createElement('option');
                option.value = charUuid;
                option.textContent = `${charName} (${charUuid})`;
                characteristicSelect.appendChild(option);
                
                // 显示特征属性
                const properties = [];
                if (characteristic.properties.read) properties.push('读取');
                if (characteristic.properties.write) properties.push('写入');
                if (characteristic.properties.notify) properties.push('通知');
                if (characteristic.properties.indicate) properties.push('指示');
                
                this.log(`发现特征: ${charName} - 属性: ${properties.join(', ')}`, 'info');
            }
            
            // 添加手动输入特征选项
            const manualCharOption = document.createElement('option');
            manualCharOption.value = 'manual';
            manualCharOption.textContent = '手动输入特征UUID...';
            characteristicSelect.appendChild(manualCharOption);

        } catch (error) {
            this.log(`获取特征时出错: ${error.message}`, 'error');
        }
    }

    // 特征选择变化处理
    async onCharacteristicChange(event) {
        const charUuid = event.target.value;
        
        if (!charUuid) {
            this.characteristic = null;
            document.getElementById('startReadingBtn').disabled = true;
            return;
        }

        // 处理手动输入特征UUID
        if (charUuid === 'manual') {
            const customUuid = prompt('请输入特征UUID（例如：00002a19-0000-1000-8000-00805f9b34fb）:');
            if (!customUuid) {
                event.target.value = '';
                return;
            }
            
            try {
                this.log(`尝试获取自定义特征: ${customUuid}`, 'info');
                const characteristic = await this.service.getCharacteristic(customUuid);
                this.characteristics.set(customUuid, characteristic);
                this.characteristic = characteristic;
                
                // 更新选择框显示自定义特征
                const option = document.createElement('option');
                option.value = customUuid;
                option.textContent = `自定义特征 (${customUuid})`;
                option.selected = true;
                event.target.insertBefore(option, event.target.lastElementChild);
                
                // 显示特征属性
                const properties = [];
                if (characteristic.properties.read) properties.push('读取');
                if (characteristic.properties.write) properties.push('写入');
                if (characteristic.properties.notify) properties.push('通知');
                if (characteristic.properties.indicate) properties.push('指示');
                
                this.log(`成功获取自定义特征: ${customUuid} - 属性: ${properties.join(', ')}`, 'success');
                document.getElementById('startReadingBtn').disabled = false;
            } catch (error) {
                this.log(`获取自定义特征失败: ${error.message}`, 'error');
                event.target.value = '';
                return;
            }
        } else {
            this.characteristic = this.characteristics.get(charUuid);
            document.getElementById('startReadingBtn').disabled = false;
            this.log(`已选择特征: ${this.getCharacteristicName(charUuid)}`, 'success');
        }
    }

    // 开始读取数据
    async startReading() {
        if (!this.characteristic) {
            this.log('请先选择一个特征', 'warning');
            return;
        }

        try {
            this.isReading = true;
            document.getElementById('startReadingBtn').disabled = true;
            document.getElementById('stopReadingBtn').disabled = false;

            // 重置实时保存
            this.resetRealtimeSave();
            
            if (this.realtimeSaveEnabled) {
                this.log('实时保存已启用，将自动保存UTF-8文本数据', 'info');
            }

            // 检查特征是否支持通知
            if (this.characteristic.properties.notify) {
                this.log('启用特征通知...', 'info');
                await this.characteristic.startNotifications();
                
                this.characteristic.addEventListener('characteristicvaluechanged', (event) => {
                    this.handleDataReceived(event.target.value);
                });
                
                this.log('已启用通知，等待数据...', 'success');
            } 
            // 如果不支持通知，尝试定期读取
            else if (this.characteristic.properties.read) {
                this.log('开始定期读取数据...', 'info');
                this.startPeriodicReading();
            } else {
                throw new Error('此特征不支持读取或通知');
            }

        } catch (error) {
            this.log(`开始读取数据时出错: ${error.message}`, 'error');
            this.isReading = false;
            document.getElementById('startReadingBtn').disabled = false;
            document.getElementById('stopReadingBtn').disabled = true;
        }
    }

    // 定期读取数据
    async startPeriodicReading() {
        const readData = async () => {
            if (!this.isReading) return;
            
            try {
                const value = await this.characteristic.readValue();
                this.handleDataReceived(value);
            } catch (error) {
                this.log(`读取数据时出错: ${error.message}`, 'error');
            }
            
            if (this.isReading) {
                setTimeout(readData, 1000); // 每秒读取一次
            }
        };
        
        readData();
    }

    // 停止读取数据
    async stopReading() {
        try {
            this.isReading = false;
            
            if (this.characteristic && this.characteristic.properties.notify) {
                await this.characteristic.stopNotifications();
                this.log('已停止通知', 'info');
            }
            
            // 刷新实时保存缓冲区
            if (this.realtimeSaveEnabled) {
                this.flushRealtimeBuffer();
                this.log('已保存剩余的实时数据', 'info');
            }
            
            document.getElementById('startReadingBtn').disabled = false;
            document.getElementById('stopReadingBtn').disabled = true;
            
            this.log('已停止读取数据', 'info');

        } catch (error) {
            this.log(`停止读取数据时出错: ${error.message}`, 'error');
        }
    }

    // 处理接收到的数据
    handleDataReceived(dataView) {
        const timestamp = new Date();
        const rawData = new Uint8Array(dataView.buffer);
        
        // 将数据转换为十六进制字符串
        const hexString = Array.from(rawData)
            .map(byte => byte.toString(16).padStart(2, '0'))
            .join(' ');
        
        // 尝试解析为ASCII文本（只包含可打印字符）
        let asciiText = '';
        try {
            const decoder = new TextDecoder('ascii', { fatal: false });
            asciiText = decoder.decode(rawData);
            // 检查是否只包含可打印ASCII字符
            if (!/^[\x20-\x7E]*$/.test(asciiText)) {
                asciiText = '';
            }
        } catch (e) {
            asciiText = '';
        }

        // 尝试解析为UTF-8文本
        let utf8Text = '';
        try {
            const decoder = new TextDecoder('utf-8', { fatal: false });
            utf8Text = decoder.decode(rawData);
            // 检查是否包含有效的UTF-8字符（排除控制字符）
            if (utf8Text && utf8Text !== asciiText) {
                // 移除控制字符，保留可见字符和常用空白字符
                utf8Text = utf8Text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
                if (!utf8Text.trim()) {
                    utf8Text = '';
                }
            } else if (utf8Text === asciiText) {
                utf8Text = ''; // 如果与ASCII相同，则不重复显示
            }
        } catch (e) {
            utf8Text = '';
        }

        const dataItem = {
            timestamp: timestamp.toISOString(),
            raw: Array.from(rawData),
            hex: hexString,
            ascii: asciiText,
            utf8: utf8Text,
            length: rawData.length
        };

        this.dataArray.push(dataItem);
        this.displayDataItem(dataItem);
        this.updateDataCount();
        
        // 实时保存UTF-8文本数据
        if (this.realtimeSaveEnabled && dataItem.utf8) {
            this.saveRealtimeData(dataItem);
        }
        
        this.log(`接收到数据: ${hexString} (${rawData.length} 字节)`, 'success');
    }

    // 显示数据项
    displayDataItem(dataItem) {
        const container = document.getElementById('dataContainer');
        
        // 如果是第一条数据，清除"暂无数据"提示
        if (container.querySelector('.no-data')) {
            container.innerHTML = '';
        }

        const dataElement = document.createElement('div');
        dataElement.className = 'data-item';
        
        let textContent = '';
        if (dataItem.ascii) {
            textContent += `<strong>ASCII文本:</strong> "${dataItem.ascii}"<br>`;
        }
        if (dataItem.utf8) {
            textContent += `<strong>UTF-8文本:</strong> "${dataItem.utf8}"<br>`;
        }
        
        dataElement.innerHTML = `
            <div class="data-timestamp">${new Date(dataItem.timestamp).toLocaleString()}</div>
            <div class="data-value">
                <strong>十六进制:</strong> ${dataItem.hex}<br>
                <strong>字节数组:</strong> [${dataItem.raw.join(', ')}]<br>
                ${textContent}
                <strong>长度:</strong> ${dataItem.length} 字节
            </div>
        `;

        container.appendChild(dataElement);
        container.scrollTop = container.scrollHeight;
    }

    // 更新数据计数
    updateDataCount() {
        document.getElementById('dataCount').textContent = `数据条数: ${this.dataArray.length}`;
    }

    // 清空数据
    clearData() {
        this.dataArray = [];
        const container = document.getElementById('dataContainer');
        container.innerHTML = '<p class="no-data">暂无数据，请连接设备并开始读取</p>';
        this.updateDataCount();
        this.log('已清空所有数据', 'info');
    }

    // 保存为JSON格式
    saveAsJSON() {
        if (this.dataArray.length === 0) {
            this.log('没有数据可保存', 'warning');
            return;
        }

        const jsonData = {
            exportTime: new Date().toISOString(),
            deviceName: this.device?.name || '未知设备',
            deviceId: this.device?.id || '未知ID',
            dataCount: this.dataArray.length,
            data: this.dataArray
        };

        const blob = new Blob([JSON.stringify(jsonData, null, 2)], { type: 'application/json' });
        this.downloadFile(blob, `bluetooth_data_${this.formatTimestamp()}.json`);
        this.log(`已保存 ${this.dataArray.length} 条数据为JSON格式`, 'success');
    }

    // 保存为CSV格式
    saveAsCSV() {
        if (this.dataArray.length === 0) {
            this.log('没有数据可保存', 'warning');
            return;
        }

        let csvContent = 'Timestamp,Hex Data,Raw Data,ASCII Text,UTF-8 Text,Length\n';
        
        this.dataArray.forEach(item => {
            const timestamp = item.timestamp;
            const hex = `"${item.hex}"`;
            const raw = `"[${item.raw.join(', ')}]"`;
            const ascii = `"${(item.ascii || '').replace(/"/g, '""')}"`;
            const utf8 = `"${(item.utf8 || '').replace(/"/g, '""')}"`;
            const length = item.length;
            
            csvContent += `${timestamp},${hex},${raw},${ascii},${utf8},${length}\n`;
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        this.downloadFile(blob, `bluetooth_data_${this.formatTimestamp()}.csv`);
        this.log(`已保存 ${this.dataArray.length} 条数据为CSV格式`, 'success');
    }

    // 下载文件
    downloadFile(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // 格式化时间戳用于文件名
    formatTimestamp() {
        const now = new Date();
        return now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
    }

    // 更新连接状态
    updateConnectionStatus(status, text) {
        const statusElement = document.getElementById('connectionStatus');
        statusElement.className = `status ${status}`;
        statusElement.querySelector('.status-text').textContent = text;
    }

    // 更新设备信息
    updateDeviceInfo() {
        if (this.device) {
            document.getElementById('deviceName').textContent = this.device.name || '未知设备';
            document.getElementById('deviceId').textContent = this.device.id || '未知ID';
            document.getElementById('deviceInfo').style.display = 'block';
        }
    }

    // 清空设备信息
    clearDeviceInfo() {
        document.getElementById('deviceInfo').style.display = 'none';
    }

    // 清空服务和特征选择
    clearServiceSelects() {
        document.getElementById('serviceSelect').innerHTML = '<option value="">请选择服务...</option>';
        document.getElementById('characteristicSelect').innerHTML = '<option value="">请先选择服务...</option>';
        this.services.clear();
        this.characteristics.clear();
    }

    // 记录日志
    log(message, type = 'info') {
        const logContainer = document.getElementById('logContainer');
        const timestamp = new Date().toLocaleTimeString();
        
        const logEntry = document.createElement('div');
        logEntry.className = `log-entry ${type}`;
        logEntry.innerHTML = `<span class="log-timestamp">[${timestamp}]</span>${message}`;
        
        logContainer.appendChild(logEntry);
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    // 清空日志
    clearLog() {
        document.getElementById('logContainer').innerHTML = '';
    }

    // 添加自定义服务UUID
    addCustomService() {
        const input = document.getElementById('customServiceInput');
        const serviceUuid = input.value.trim();
        
        if (!serviceUuid) {
            this.log('请输入服务UUID', 'warning');
            return;
        }
        
        // 验证UUID格式
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const shortUuidPattern = /^[0-9a-f]{4}$/i;
        
        if (!uuidPattern.test(serviceUuid) && !shortUuidPattern.test(serviceUuid)) {
            this.log('UUID格式不正确，请使用标准格式（如：0000180f-0000-1000-8000-00805f9b34fb 或 180f）', 'error');
            return;
        }
        
        // 转换短UUID为完整UUID
        let fullUuid = serviceUuid;
        if (shortUuidPattern.test(serviceUuid)) {
            fullUuid = `0000${serviceUuid.toLowerCase()}-0000-1000-8000-00805f9b34fb`;
        }
        
        if (this.customServices.has(fullUuid)) {
            this.log('此服务UUID已存在', 'warning');
            return;
        }
        
        this.customServices.add(fullUuid);
        this.updateCustomServicesList();
        input.value = '';
        
        this.log(`已添加自定义服务UUID: ${fullUuid}`, 'success');
    }

    // 移除自定义服务UUID
    removeCustomService(serviceUuid) {
        this.customServices.delete(serviceUuid);
        this.updateCustomServicesList();
        this.log(`已移除自定义服务UUID: ${serviceUuid}`, 'info');
    }

    // 更新自定义服务列表显示
    updateCustomServicesList() {
        const container = document.getElementById('customServicesList');
        container.innerHTML = '';
        
        this.customServices.forEach(serviceUuid => {
            const tag = document.createElement('div');
            tag.className = 'service-tag';
            tag.innerHTML = `
                <span>${serviceUuid}</span>
                <button class="remove-btn" onclick="bluetoothReader.removeCustomService('${serviceUuid}')" title="移除">×</button>
            `;
            container.appendChild(tag);
        });
    }

    // 实时保存UTF-8文本数据
    saveRealtimeData(dataItem) {
        const realtimeEntry = {
            timestamp: dataItem.timestamp,
            deviceName: this.device?.name || '未知设备',
            utf8Text: dataItem.utf8
        };
        
        this.realtimeData.push(realtimeEntry);
        
        // 创建文本内容
        const textContent = `[${new Date(dataItem.timestamp).toLocaleString()}] ${dataItem.utf8}\n`;
        
        // 创建并下载文件
        const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
        const filename = `realtime_utf8_${this.formatTimestamp()}.txt`;
        
        // 使用累积方式保存，避免频繁下载
        this.appendToRealtimeFile(textContent);
        
        this.log(`实时保存UTF-8文本: "${dataItem.utf8}"`, 'info');
    }

    // 累积实时数据并定期保存
    appendToRealtimeFile(textContent) {
        if (!this.realtimeBuffer) {
            this.realtimeBuffer = '';
            this.realtimeFilename = `realtime_utf8_${this.formatTimestamp()}.txt`;
        }
        
        this.realtimeBuffer += textContent;
        
        // 每10条数据或每30秒保存一次
        if (!this.realtimeSaveTimer) {
            this.realtimeSaveTimer = setTimeout(() => {
                this.flushRealtimeBuffer();
            }, 30000); // 30秒
        }
        
        if (this.realtimeData.length % 10 === 0) {
            this.flushRealtimeBuffer();
        }
    }

    // 刷新实时保存缓冲区
    flushRealtimeBuffer() {
        if (this.realtimeBuffer && this.realtimeBuffer.trim()) {
            const blob = new Blob([this.realtimeBuffer], { type: 'text/plain;charset=utf-8' });
            this.downloadFile(blob, this.realtimeFilename);
            
            this.log(`已保存实时UTF-8文本数据到: ${this.realtimeFilename}`, 'success');
            
            // 重置缓冲区
            this.realtimeBuffer = '';
            this.realtimeFilename = `realtime_utf8_${this.formatTimestamp()}.txt`;
        }
        
        if (this.realtimeSaveTimer) {
            clearTimeout(this.realtimeSaveTimer);
            this.realtimeSaveTimer = null;
        }
    }

    // 开始读取数据时重置实时保存
    resetRealtimeSave() {
        this.realtimeData = [];
        this.realtimeBuffer = '';
        if (this.realtimeSaveTimer) {
            clearTimeout(this.realtimeSaveTimer);
            this.realtimeSaveTimer = null;
        }
    }

    // 获取服务名称
    getServiceName(uuid) {
        const services = {
            '0000180f-0000-1000-8000-00805f9b34fb': '电池服务',
            '0000180d-0000-1000-8000-00805f9b34fb': '心率服务',
            '0000180a-0000-1000-8000-00805f9b34fb': '设备信息服务',
            '00001800-0000-1000-8000-00805f9b34fb': '通用访问服务',
            '00001801-0000-1000-8000-00805f9b34fb': '通用属性服务'
        };
        return services[uuid] || '未知服务';
    }

    // 获取特征名称
    getCharacteristicName(uuid) {
        const characteristics = {
            '00002a19-0000-1000-8000-00805f9b34fb': '电池电量',
            '00002a37-0000-1000-8000-00805f9b34fb': '心率测量',
            '00002a29-0000-1000-8000-00805f9b34fb': '制造商名称',
            '00002a24-0000-1000-8000-00805f9b34fb': '型号',
            '00002a25-0000-1000-8000-00805f9b34fb': '序列号',
            '00002a27-0000-1000-8000-00805f9b34fb': '硬件版本',
            '00002a26-0000-1000-8000-00805f9b34fb': '固件版本',
            '00002a28-0000-1000-8000-00805f9b34fb': '软件版本'
        };
        return characteristics[uuid] || '未知特征';
    }
}

// 页面加载完成后初始化应用
let bluetoothReader;
document.addEventListener('DOMContentLoaded', () => {
    bluetoothReader = new BluetoothDataReader();
});
