# 低功耗蓝牙数据读取器

一个基于Web Bluetooth API的网页应用，用于连接低功耗蓝牙(BLE)设备并读取数据，支持实时显示和本地保存。

## 功能特性

- 🔗 **蓝牙设备连接**: 搜索并连接附近的BLE设备
- 📊 **实时数据读取**: 支持通知模式和定期轮询模式
- 💾 **数据保存**: 支持JSON和CSV格式导出
- 🎯 **服务发现**: 自动发现设备服务和特征
- 📝 **操作日志**: 详细的连接和操作日志记录
- 📱 **响应式设计**: 支持桌面和移动设备

## 浏览器兼容性

此应用需要支持Web Bluetooth API的浏览器：

- ✅ Chrome 56+
- ✅ Edge 79+
- ✅ Opera 43+
- ❌ Firefox (暂不支持)
- ❌ Safari (暂不支持)

## 使用方法

### 1. 启动应用

直接在支持的浏览器中打开 `index.html` 文件，或通过本地服务器运行：

```bash
# 使用Python启动本地服务器
python -m http.server 8000

# 或使用Node.js
npx http-server

# 然后访问 http://localhost:8000
```

### 2. 连接蓝牙设备

1. 点击 **"🔗 连接蓝牙设备"** 按钮
2. 在弹出的设备选择对话框中选择要连接的BLE设备
3. 等待连接成功，设备信息将显示在状态面板中

### 3. 选择服务和特征

1. 连接成功后，应用会自动发现设备的所有服务
2. 在 **"选择服务"** 下拉菜单中选择要使用的服务
3. 选择服务后，在 **"选择特征"** 下拉菜单中选择要读取的特征

### 4. 开始读取数据

1. 选择特征后，点击 **"📊 开始读取数据"** 按钮
2. 应用会根据特征属性自动选择读取模式：
   - **通知模式**: 如果特征支持通知，会启用实时通知
   - **轮询模式**: 如果只支持读取，会每秒轮询一次数据

### 5. 查看和保存数据

- **实时显示**: 接收到的数据会实时显示在数据面板中
- **数据格式**: 显示十六进制、字节数组、文本（如果可读）和数据长度
- **保存数据**: 
  - 点击 **"💾 保存为JSON"** 导出JSON格式
  - 点击 **"📄 保存为CSV"** 导出CSV格式

## 数据格式说明

### JSON格式
```json
{
  "exportTime": "2024-01-01T12:00:00.000Z",
  "deviceName": "设备名称",
  "deviceId": "设备ID",
  "dataCount": 100,
  "data": [
    {
      "timestamp": "2024-01-01T12:00:00.000Z",
      "raw": [72, 101, 108, 108, 111],
      "hex": "48 65 6c 6c 6f",
      "text": "Hello",
      "length": 5
    }
  ]
}
```

### CSV格式
```csv
Timestamp,Hex Data,Raw Data,Text Data,Length
2024-01-01T12:00:00.000Z,"48 65 6c 6c 6f","[72, 101, 108, 108, 111]","Hello",5
```

## 常见问题

### Q: 为什么找不到我的蓝牙设备？
A: 确保：
- 设备已开启并处于可发现状态
- 设备支持低功耗蓝牙(BLE)
- 浏览器已获得蓝牙权限
- 设备未被其他应用占用

### Q: 连接后无法读取数据？
A: 检查：
- 选择的特征是否支持读取或通知
- 设备是否需要配对或认证
- 查看操作日志中的错误信息

### Q: 数据显示为乱码？
A: 这是正常现象，因为：
- BLE数据通常是二进制格式
- 应用会同时显示十六进制和原始字节
- 只有当数据是可打印ASCII字符时才显示文本

### Q: 为什么在Firefox中无法使用？
A: Firefox目前不支持Web Bluetooth API，请使用Chrome、Edge或Opera浏览器。

## 安全注意事项

- 此应用只能在HTTPS或localhost环境下运行
- 用户必须手动选择要连接的设备
- 应用无法自动连接设备或在后台运行
- 所有数据都保存在本地，不会上传到服务器

## 技术实现

### 核心技术
- **Web Bluetooth API**: 用于蓝牙设备连接和通信
- **GATT协议**: 通用属性配置文件，用于BLE数据交换
- **JavaScript ES6+**: 现代JavaScript特性
- **CSS Grid/Flexbox**: 响应式布局

### 主要流程
1. **设备发现**: 使用 `navigator.bluetooth.requestDevice()`
2. **GATT连接**: 连接到设备的GATT服务器
3. **服务发现**: 获取设备提供的所有服务
4. **特征操作**: 读取特征值或启用通知
5. **数据处理**: 解析接收到的ArrayBuffer数据

## 开发和定制

### 文件结构
```
├── index.html          # 主页面
├── styles.css          # 样式文件
├── bluetooth.js        # 核心JavaScript逻辑
└── README.md          # 说明文档
```

### 自定义服务UUID
在 `bluetooth.js` 中的 `connectDevice()` 方法里修改 `optionalServices` 数组：

```javascript
optionalServices: [
    'your-custom-service-uuid',
    'battery_service',
    // ... 其他服务
]
```

### 添加自定义数据解析
在 `handleDataReceived()` 方法中添加特定的数据解析逻辑：

```javascript
// 示例：解析温度数据
if (this.characteristic.uuid === 'temperature-characteristic-uuid') {
    const temperature = dataView.getInt16(0, true) / 100;
    // 处理温度数据
}
```

## 许可证

MIT License - 可自由使用、修改和分发。

## 贡献

欢迎提交Issue和Pull Request来改进这个项目！
