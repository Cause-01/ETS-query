// server.js - 完整修复版（带错误处理）
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = 8000;

// ============= 自定义错误类 =============
class AppError extends Error {
    constructor(message, statusCode, errorCode = null) {
        super(message);
        this.statusCode = statusCode;
        this.errorCode = errorCode;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

class AuthenticationError extends AppError {
    constructor(message = '认证失败') {
        super(message, 401, 'AUTH_ERROR');
    }
}

class ValidationError extends AppError {
    constructor(message = '输入验证失败') {
        super(message, 400, 'VALIDATION_ERROR');
    }
}

class NotFoundError extends AppError {
    constructor(message = '资源未找到') {
        super(message, 404, 'NOT_FOUND');
    }
}

class ExternalServiceError extends AppError {
    constructor(message = '外部服务调用失败', originalError = null) {
        super(message, 503, 'EXTERNAL_SERVICE_ERROR');
        this.originalError = originalError;
    }
}

// ============= Async Handler =============
const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

// ============= 中间件配置 =============
app.use(cors({
    origin: [
        'http://localhost:5173',
        'http://9706e7d.r36.cpolar.top',
        'http://9706e7d.r36.cpolar.top'
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Cookie']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('../frontend'));

app.use((req, res, next) => {
    const allowedOrigins = [
        'http://localhost:5173',
        'http://9706e7d.r36.cpolar.top',
        'http://9706e7d.r36.cpolar.top'
    ];

    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
        res.header('Access-Control-Allow-Origin', origin);
    }

    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cookie');

    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// ============= 账号配置 =============
const ACCOUNTS = {
    "周展宏": {
        "phone": "gFks16HyTBgEY53WVwtpR8hkEF6LDw/g4rm7UhmjIJvZizwfO6FoBu2MxOcyJE1Pi+tQtn++ZtTBZdrJ+qOAOiBTVC+6gEpc6tzNdGNu4KGUDQsR+Te0sgqAq3jMYhKoiof4ZncPboTzZ6YmmPtbdG8IFOIUq8843IPQdnpKhiE=",
        "password": "2OQmduUbUUWw72KndptWvBM66efmE7IMjceQHTydwj5/VeP9ySlodj+sMgfs4Dl9YDRyA+w9sZMVERQlzqDIxoDB+kgE3xDQ6lFflOyj+c4+bxn12ZUxgaMJ6oI9BX82agc0trvKfJMIDuKjhU5Zi+u9cx/TvhC1TcOMwfXKDjA=="
    },
    "徐亚飞": {
        "phone": "yF33JG+/yN8RH1ibyVWgzT49hsuIZVorfq0k59LojAiWWn9lTqSGOzEcEzmM+El/DoWqLflvQUAHu2fOhoFf4DcE4NwLLjG/BcJVRSIs85XcA6AqfakC0Hejr/iuOLQH2ISqVRdpWlxYZKgSNprTPtd5mnb/efBy52uF0b0e9OA=",
        "password": "puZVbJW0SKks9/nDvJNfZ1eQHgVa6CXRZW59Gloeo07HOSNNZw89uFqmMVfM98rwt+JN6NZXjpHNlVQApSceHuNpZrTDcz12pmdW6netzlZS0UbITU9Fw5aUvKoCtT5M4+f8GojyUMZJbS6L0RIIXTJJlCF2Bt/AA1gwWWX3tGY="
    }
};

// ============= 常量 =============
const LOGIN_URL = "https://agent.ets100.com/agent/login";
const HEADERS = {
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "Accept-Encoding": "gzip, deflate, br, zstd",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6",
    "Connection": "keep-alive",
    "Content-Type": "application/x-www-form-urlencoded",
    "Host": "agent.ets100.com",
    "Origin": "https://agent.ets100.com",
    "Referer": "https://agent.ets100.com/html/student-search.html",
    "Sec-Ch-Ua": "\"Not(A:Brand\";v=\"99\", \"Microsoft Edge\";v=\"133\", \"Chromium\";v=\"133\"",
    "Sec-Ch-Ua-Mobile": "?0",
    "Sec-Ch-Ua-Platform": "\"Windows\"",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36 Edg/133.0.0.0",
    "X-Requested-With": "XMLHttpRequest"
};

let current_cookies = {};
let student;

// ============= Cookie 管理 =============
function mergeSetCookieHeaders(setCookieHeaders) {
    if (!setCookieHeaders) return;
    for (const cookieStr of setCookieHeaders) {
        const firstPart = cookieStr.split(';')[0];
        const eqIndex = firstPart.indexOf('=');
        if (eqIndex > 0) {
            const key = firstPart.substring(0, eqIndex).trim();
            const value = firstPart.substring(eqIndex + 1).trim();
            current_cookies[key] = value;
        }
    }
    HEADERS["Cookie"] = Object.keys(current_cookies)
        .map(k => `${k}=${current_cookies[k]}`)
        .join('; ');
}

// ============= 重试机制 =============
async function retryRequest(fn, maxRetries = 2, delay = 1000) {
    let lastError;

    for (let i = 0; i < maxRetries; i++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;
            console.warn(`⚠️ 请求失败，尝试重试 ${i + 1}/${maxRetries}`, error.message);

            if (error.response && [400, 401, 403, 404].includes(error.response.status)) {
                throw error;
            }

            if (i < maxRetries - 1) {
                await new Promise(resolve => setTimeout(resolve, delay * (i + 1)));
            }
        }
    }

    throw lastError;
}

// ============= 登录函数 =============
async function login(account) {
    console.log(`🔐 尝试登录账号: ${account}`);
    const acc = ACCOUNTS[account];
    if (!acc) {
        throw new ValidationError(`未知账号: ${account}`);
    }

    const login_payload = new URLSearchParams();
    login_payload.append('phone', acc.phone);
    login_payload.append('password', acc.password);
    login_payload.append('remember', '0');

    try {
        const response = await axios.post(LOGIN_URL, login_payload, {
            headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
            withCredentials: true,
            maxRedirects: 0,
            validateStatus: (s) => s >= 200 && s < 400,
            timeout: 10000
        });

        console.log("✅ 登录成功，状态码：", response.status);
        mergeSetCookieHeaders(response.headers['set-cookie']);
        console.log("🍪 合并后的 Cookie：", HEADERS["Cookie"]);
        return true;
    } catch (err) {
        console.error("❌ 登录错误:", err.message);
        if (err.response) {
            console.error('登录响应数据:', err.response.data);
            mergeSetCookieHeaders(err.response.headers?.['set-cookie']);
        }
        throw new AuthenticationError('登录失败: ' + err.message);
    }
}

// ============= 通用请求函数（增强版） =============
async function makeRequest(url, data = {}, account = '徐亚飞') {
    return retryRequest(async () => {
        try {
            if (!current_cookies || Object.keys(current_cookies).length === 0) {
                console.log('🔐 Cookie 为空，尝试登录...');
                await login(account);
            }

            const formData = new URLSearchParams();
            for (const k in data) {
                const val = data[k];
                if (Array.isArray(val)) {
                    for (const v of val) formData.append(k, v);
                } else {
                    formData.append(k, String(val));
                }
            }

            const resp = await axios.post(url, formData, {
                headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
                withCredentials: true,
                maxRedirects: 0,
                validateStatus: (s) => s >= 200 && s < 400,
                timeout: 10000
            });

            if (resp.headers && resp.headers['set-cookie']) {
                mergeSetCookieHeaders(resp.headers['set-cookie']);
            }

            const redirectedToLogin = resp.request?.res?.responseUrl && resp.request.res.responseUrl.includes('login.html');
            if (redirectedToLogin) {
                console.warn('⚠️ 检测到可能被重定向到登录页，重新登录后重试');
                await login(account);
                const resp2 = await axios.post(url, formData, {
                    headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
                    withCredentials: true,
                    maxRedirects: 0,
                    validateStatus: (s) => s >= 200 && s < 400,
                    timeout: 10000
                });
                if (resp2.headers && resp2.headers['set-cookie']) mergeSetCookieHeaders(resp2.headers['set-cookie']);
                return resp2;
            }

            return resp;
        } catch (err) {
            if (err.code === 'ECONNABORTED') {
                throw new ExternalServiceError('请求超时，请稍后重试', err);
            }
            if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED') {
                throw new ExternalServiceError('无法连接到外部服务', err);
            }
            if (err.response) {
                const status = err.response.status;
                if (status === 401) throw new AuthenticationError('认证失败，请重新登录');
                if (status === 404) throw new NotFoundError('请求的资源不存在');
                if (status >= 500) throw new ExternalServiceError(`外部服务错误 (${status})`, err);
                if (err.response.headers && err.response.headers['set-cookie']) {
                    mergeSetCookieHeaders(err.response.headers['set-cookie']);
                }
            }
            throw err;
        }
    }, 2);
}

// ============= 辅助查询函数（带详细日志） =============

async function getSchoolId(school_name, account, school_level = '2') {
    console.log('🔍 [getSchoolId] 开始查询学校:', school_name, '层级:', school_level === '1' ? '高中' : '初中');

    // 尝试多种查询策略
    const searchStrategies = [
        school_name,
        school_name.replace(/市|区|镇|街道|村|初级中学|中学|小学/g, ''),
        school_name.split(/市|区|镇/).pop()?.trim(),
        school_name.substring(0, 15)
    ].filter(Boolean);

    console.log('🔍 [getSchoolId] 尝试的搜索关键词:', searchStrategies);

    // 尝试不同的区域ID
    const districts = [
        { id: "54329", name: "禅城区" },
        { id: "54341", name: "南海区" },
        { id: "54364", name: "顺德区" },
        { id: "54386", name: "三水区" },
        { id: "54392", name: "高明区" }
    ];

    // 根据学校名判断区域
    let targetDistrict = "54329";
    for (const dist of districts) {
        if (school_name.includes(dist.name)) {
            targetDistrict = dist.id;
            console.log(`✅ [getSchoolId] 识别到区域: ${dist.name} (${dist.id})`);
            break;
        }
    }

    const url = "https://agent.ets100.com/school/school-list";

    for (const keyword of searchStrategies) {
        const data = {
            "province": "5467",
            "city": "5473",
            "district": targetDistrict,
            "school_level": school_level,
            "word": keyword,
            "offset": "1"
        };

        console.log(`📤 [getSchoolId] 尝试关键词: "${keyword}"`, data);

        try {
            const resp = await makeRequest(url, data, account);

            if (resp && resp.status === 200) {
                const result = resp.data;

                if (result.code === 0) {
                    const schools = result.data?.school || [];
                    console.log(`✅ [getSchoolId] 找到 ${schools.length} 所学校`);

                    if (schools.length > 0) {
                        let matchedSchool = schools.find(s =>
                            s.school_name === school_name ||
                            s.school_name.includes(keyword) ||
                            keyword.includes(s.school_name)
                        );

                        if (!matchedSchool) {
                            matchedSchool = schools[0];
                        }

                        console.log('🏫 [getSchoolId] 匹配到学校:', matchedSchool);
                        return {
                            school_id: matchedSchool.school_id,
                            district_id: targetDistrict,
                            school_name: matchedSchool.school_name
                        };
                    }
                }
            }
        } catch (err) {
            console.error(`❌ [getSchoolId] 查询关键词 "${keyword}" 出错:`, err.message);
        }
    }

    console.warn('⚠️ [getSchoolId] 所有查询策略都未找到学校');
    return null;
}

async function queryByStudentName(schoolInfo, student_name, account, school_level = '2') {
    console.log('🔍 [queryByStudentName] 开始查询学生');

    let school_id, district_id;
    if (typeof schoolInfo === 'object' && schoolInfo !== null) {
        school_id = schoolInfo.school_id;
        district_id = schoolInfo.district_id || "54329";
        console.log('📝 [queryByStudentName] 学校信息:', schoolInfo);
    } else {
        school_id = schoolInfo;
        district_id = "54329";
        console.log('📝 [queryByStudentName] 学校ID:', school_id);
    }

    console.log('📝 [queryByStudentName] 学生姓名:', student_name);
    console.log('📝 [queryByStudentName] 学校层级:', school_level === '1' ? '高中' : '初中');
    console.log('📝 [queryByStudentName] 区域ID:', district_id);

    const url = "https://agent.ets100.com/student/query-by-student-name";
    const data = {
        "city_id": "5473",
        "district_id": district_id,
        "school_id": school_id,
        "school_level": school_level,
        "student_name": student_name
    };

    console.log('📤 [queryByStudentName] 请求参数:', data);

    try {
        const resp = await makeRequest(url, data, account);
        console.log('📥 [queryByStudentName] 响应状态:', resp?.status);
        console.log('📥 [queryByStudentName] 完整响应:', JSON.stringify(resp?.data, null, 2));

        const result = resp?.data;
        if (result?.code === 0) {
            const students = result.data?.students || [];
            console.log(`✅ [queryByStudentName] 查询成功，找到 ${students.length} 个学生`);
        }
        return result;
    } catch (err) {
        console.error('❌ [queryByStudentName] 查询出错:', err.message);
        return null;
    }
}

async function queryByTel(student_tel, account, school_level = '2') {
    console.log('🔍 [queryByTel] 开始查询手机号:', student_tel);
    console.log('📝 [queryByTel] 学校层级:', school_level === '1' ? '高中' : '初中');

    const url = "https://agent.ets100.com/student/query-by-tel";
    const data = {
        "city_id": "5473",
        "school_level": school_level,
        "student_tel": student_tel
    };

    console.log('📤 [queryByTel] 请求参数:', data);

    try {
        const resp = await makeRequest(url, data, account);
        console.log('📥 [queryByTel] 响应状态:', resp?.status);
        console.log('📥 [queryByTel] 完整响应:', JSON.stringify(resp?.data, null, 2));

        if (!resp || resp.status !== 200) {
            console.warn('⚠️ [queryByTel] 返回非200或无响应', resp?.status);
            return null;
        }

        const result = resp.data;
        if (result?.code === 0) {
            const students = result.data?.students || [];
            console.log(`✅ [queryByTel] 查询成功，找到 ${students.length} 个学生`);
        }
        return result;
    } catch (err) {
        console.error('❌ [queryByTel] 查询出错:', err.message);
        return null;
    }
}

async function queryByEcard(ecard_number, account, school_level = '2') {
    console.log('🔍 [queryByEcard] 开始查询一卡通:', ecard_number);
    console.log('📝 [queryByEcard] 学校层级:', school_level === '1' ? '高中' : '初中');

    const url = "https://agent.ets100.com/student/query-by-ecard";
    const data = {
        "ecard_number": ecard_number,
        "school_level": school_level
    };

    console.log('📤 [queryByEcard] 请求参数:', data);

    try {
        const resp = await makeRequest(url, data, account);
        console.log('📥 [queryByEcard] 响应状态:', resp?.status);
        console.log('📥 [queryByEcard] 完整响应:', JSON.stringify(resp?.data, null, 2));

        const result = resp?.data;
        if (result?.code === 0) {
            const students = result.data?.students || [];
            console.log(`✅ [queryByEcard] 查询成功，找到 ${students.length} 个学生`);
        }
        return result;
    } catch (err) {
        console.error('❌ [queryByEcard] 查询出错:', err.message);
        return null;
    }
}

async function queryStudentTel(student_user_id, account) {
    console.log('🔍 [queryStudentTel] 开始查询学生电话, user_id:', student_user_id);

    const url = "https://agent.ets100.com/student/query-student-tel";
    const data = { "student_user_id": student_user_id };

    try {
        const resp = await makeRequest(url, data, account);
        console.log('📥 [queryStudentTel] 响应:', JSON.stringify(resp?.data, null, 2));

        if (resp && resp.status === 200) {
            const r = resp.data;
            if (r.code === 0) {
                const tel = r.data?.student_tel || null;
                console.log(`✅ [queryStudentTel] 获取到电话:`, tel);
                return tel;
            }
        }
    } catch (err) {
        console.error('❌ [queryStudentTel] 查询出错:', err.message);
    }
    return null;
}

async function queryStudentDetail(student_user_id, account) {
    console.log('🔍 [queryStudentDetail] 开始查询学生详情, user_id:', student_user_id);

    const url = "https://agent.ets100.com/student/query-student-detail";
    const data = { "student_user_id": student_user_id };

    try {
        const resp = await makeRequest(url, data, account);
        console.log('📥 [queryStudentDetail] 响应:', JSON.stringify(resp?.data, null, 2));

        if (resp && resp.status === 200) {
            const r = resp.data;
            if (r.code === 0) {
                console.log(`✅ [queryStudentDetail] 获取到详细信息`);
                return r.data || null;
            }
        }
    } catch (err) {
        console.error('❌ [queryStudentDetail] 查询出错:', err.message);
    }
    return null;
}

// ============= API 路由 =============

app.get('/api/health', asyncHandler(async (req, res) => {
    res.json({
        success: true,
        message: '服务正常运行',
        timestamp: new Date().toISOString(),
        cookieStatus: Object.keys(current_cookies).length > 0 ? '已登录' : '未登录'
    });
}));

app.post('/api/login', asyncHandler(async (req, res) => {
    const { account } = req.body;

    if (!account || !ACCOUNTS[account]) {
        throw new ValidationError('无效的账号名称');
    }

    await login(account);

    res.json({
        success: true,
        message: '登录成功',
        cookie: HEADERS["Cookie"] || null,
        timestamp: new Date().toISOString()
    });
}));

// ✅ 修复后的查询接口（支持高中/初中+动态区域+自动识别）
app.post('/api/query', asyncHandler(async (req, res) => {
    const { query_type, query_value, account, school_level } = req.body;

    console.log('📥 收到查询请求:', { query_type, query_value, account, school_level });

    if (!query_type || !query_value) {
        throw new ValidationError('query_type 和 query_value 为必填项');
    }

    const validTypes = ['school_name', 'phone', 'ecard'];
    if (!validTypes.includes(query_type)) {
        throw new ValidationError(`query_type 必须是 ${validTypes.join(', ')} 之一`);
    }

    // 🔥 智能识别学校层级
    let level = school_level || '2'; // 默认初中

    // 如果是学校+姓名查询，尝试从学校名识别高中
    if (query_type === "school_name" && !school_level) {
        const schoolName = String(query_value).split(",")[0];
        // 高中关键词：高级中学、高中、实验中学（有些实验中学是高中）
        if (schoolName.includes('高中') ||
            schoolName.includes('高级中学') ||
            schoolName.match(/第[一二三四五六七八九十\d]+中学$/) ||
            schoolName.includes('实验中学')) {
            level = '1'; // 高中
            console.log('🎓 自动识别为高中');
        }
    }

    console.log('📚 学校层级:', level === '1' ? '高中' : '初中');

    let result;

    if (query_type === "school_name") {
        const parts = String(query_value).replace("，", ",").split(",");
        if (parts.length !== 2) {
            throw new ValidationError("学校查询格式错误，应为：学校名,学生姓名");
        }

        const school_name = parts[0].trim();
        const student_name = parts[1].trim();

        console.log('🏫 查询学校ID:', school_name);

        // 🔥 先用识别的 level 查询，如果找不到再尝试另一个 level
        let schoolInfo = await getSchoolId(school_name, account, level);

        if (!schoolInfo && level === '2') {
            console.log('⚠️ 初中查询未找到，尝试高中查询...');
            schoolInfo = await getSchoolId(school_name, account, '1');
            if (schoolInfo) {
                level = '1';
                console.log('✅ 在高中找到了学校');
            }
        } else if (!schoolInfo && level === '1') {
            console.log('⚠️ 高中查询未找到，尝试初中查询...');
            schoolInfo = await getSchoolId(school_name, account, '2');
            if (schoolInfo) {
                level = '2';
                console.log('✅ 在初中找到了学校');
            }
        }

        console.log('✅ 获取到学校信息:', schoolInfo);

        if (!schoolInfo || !schoolInfo.school_id) {
            throw new NotFoundError(`未找到学校：${school_name}`);
        }

        console.log('👤 查询学生:', { schoolInfo, student_name, level });
        result = await queryByStudentName(schoolInfo, student_name, account, level);
        console.log('📦 查询结果:', JSON.stringify(result, null, 2));

    } else if (query_type === "phone") {
        console.log('📱 通过手机号查询:', query_value);

        // 🔥 手机号查询：先查初中，找不到再查高中
        result = await queryByTel(query_value, account, level);

        if ((!result || result.code !== 0 || !result.data?.students?.length) && level === '2') {
            console.log('⚠️ 初中未找到，尝试高中查询...');
            result = await queryByTel(query_value, account, '1');
            if (result && result.code === 0 && result.data?.students?.length) {
                level = '1';
                console.log('✅ 在高中找到了学生');
            }
        }

        console.log('📦 查询结果:', JSON.stringify(result, null, 2));

    } else {
        console.log('💳 通过一卡通查询:', query_value);

        // 🔥 E卡号查询：先查初中，找不到再查高中
        result = await queryByEcard(query_value, account, level);

        if ((!result || result.code !== 0 || !result.data?.students?.length) && level === '2') {
            console.log('⚠️ 初中未找到，尝试高中查询...');
            result = await queryByEcard(query_value, account, '1');
            if (result && result.code === 0 && result.data?.students?.length) {
                level = '1';
                console.log('✅ 在高中找到了学生');
            }
        }

        console.log('📦 查询结果:', JSON.stringify(result, null, 2));
    }

    if (!result || result.code !== 0) {
        const errorMsg = result?.msg || '未找到匹配的学生信息';
        console.warn('⚠️ 查询失败:', errorMsg);
        throw new NotFoundError(errorMsg);
    }

    const students = result.data?.students || [];
    console.log(`✅ 找到 ${students.length} 个学生`);

    // 查询学生电话和E卡号（并发处理）
    await Promise.all(students.map(async (stu) => {
        const user_id = stu.user_id || stu.userId || stu.id || stu.student_id;

        stu.ecard = stu.number || stu.ecard_number || stu.ecard || null;

        if (user_id) {
            try {
                const student_tel = await queryStudentTel(user_id, account);
                stu.phone = student_tel || stu.login || stu.login_mask;
                console.log(`📞 学生 ${stu.student_name} 的电话:`, stu.phone);

                if (!stu.ecard) {
                    const detailInfo = await queryStudentDetail(user_id, account);
                    if (detailInfo) {
                        stu.ecard = detailInfo.number || detailInfo.ecard_number || detailInfo.ecard || null;
                        console.log(`💳 学生 ${stu.student_name} 的E卡号:`, stu.ecard);
                    }
                } else {
                    console.log(`💳 学生 ${stu.student_name} 的E卡号:`, stu.ecard);
                }
            } catch (err) {
                console.warn(`⚠️ 无法获取学生 ${user_id} 的信息:`, err.message);
            }
        }
    }));

    if (students.length > 0) {
        student = students[0];
    }

    res.json({
        success: true,
        data: students,
        count: students.length,
        school_level: level === '1' ? '高中' : '初中',
        timestamp: new Date().toISOString()
    });
}));

// ✅ 重置密码接口（增强版）
app.post('/api/reset-password', asyncHandler(async (req, res) => {
    console.log("=== 🌀 重置密码请求开始 ===");
    console.log("请求数据:", req.body);

    const { student_id, student_tel, account } = req.body;

    if (!student_id && !student) {
        throw new ValidationError('student_id 为必填项或需要先查询学生');
    }

    const url = "https://agent.ets100.com/student/reset-students-password";
    const data = {
        "student_ids[]": student_id || student.id
    };

    const response = await makeRequest(url, data, account);
    console.log("📦 重置返回结果:", response?.data);

    if (response?.data?.code === 0) {
        console.log("✅ 重置密码成功");
        return res.json({
            success: true,
            message: "密码重置成功",
            timestamp: new Date().toISOString()
        });
    }

    if (response?.data?.msg?.includes("未加入班级")) {
        console.warn("⚠️ 检测到未加入班级，尝试重新登录并重试");
        await login(account || '徐亚飞');

        const retryResponse = await makeRequest(url, data, account);
        console.log("📦 重试返回结果:", retryResponse?.data);

        if (retryResponse?.data?.code === 0) {
            return res.json({
                success: true,
                message: "密码重置成功（重试后）",
                timestamp: new Date().toISOString()
            });
        }
    }

    throw new AppError(response?.data?.msg || '密码重置失败', 400, 'RESET_FAILED');
}));

// 批量重置密码
app.post('/api/batch-reset-password', asyncHandler(async (req, res) => {
    console.log('=== 🌀 批量重置密码请求开始 ===');

    const { student_tels, account } = req.body;

    if (!Array.isArray(student_tels) || student_tels.length === 0) {
        throw new ValidationError('student_tels 必须为非空数组');
    }

    const useAccount = account || '周展宏';
    const results = [];

    for (const tel of student_tels) {
        try {
            const q = await queryByTel(tel, useAccount);
            if (!q || q.code !== 0) {
                results.push({ student_tel: tel, success: false, message: q?.msg || '查询失败' });
                continue;
            }

            const studs = q.data?.students || [];
            if (!studs.length) {
                results.push({ student_tel: tel, success: false, message: '未找到学生' });
                continue;
            }

            const s = studs[0];
            const student_id = s.user_id || s.userId || s.id || s.student_id || null;

            if (!student_id) {
                results.push({ student_tel: tel, success: false, message: '无法确定学生ID' });
                continue;
            }

            const resetData = { 'student_ids[]': student_id };
            let rr = await makeRequest('https://agent.ets100.com/student/reset-students-password', resetData, useAccount);
            let rres = rr.data;

            if (rres.code !== 0 && rres.msg && rres.msg.includes('没有加入班级')) {
                await login(useAccount);
                rr = await makeRequest('https://agent.ets100.com/student/reset-students-password', resetData, useAccount);
                rres = rr.data;
            }

            if (rres.code === 0) {
                results.push({ student_tel: tel, success: true, message: rres.msg || '重置成功' });
            } else {
                results.push({ student_tel: tel, success: false, message: rres.msg || '重置失败', code: rres.code });
            }
        } catch (err) {
            console.error('批量处理出错:', err.message);
            results.push({ student_tel: tel, success: false, message: err.message });
        }
    }

    res.json({
        success: true,
        data: results,
        timestamp: new Date().toISOString()
    });
}));

// ============= 404 处理 =============
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: '请求的接口不存在',
        errorCode: 'ROUTE_NOT_FOUND',
        path: req.originalUrl,
        timestamp: new Date().toISOString()
    });
});

// ============= 全局错误处理中间件 =============
function errorHandler(err, req, res, next) {
    console.error('❌ 错误详情:', {
        message: err.message,
        stack: err.stack,
        url: req.originalUrl,
        method: req.method,
        timestamp: new Date().toISOString()
    });

    if (err.isOperational) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            errorCode: err.errorCode,
            timestamp: new Date().toISOString()
        });
    }

    if (err.response) {
        return res.status(err.response.status || 500).json({
            success: false,
            error: '外部服务调用失败',
            errorCode: 'AXIOS_ERROR',
            details: err.message,
            timestamp: new Date().toISOString()
        });
    }

    res.status(500).json({
        success: false,
        error: '服务器内部错误',
        errorCode: 'INTERNAL_ERROR',
        timestamp: new Date().toISOString()
    });
}

app.use(errorHandler);

// ============= 优雅关闭 =============
process.on('SIGTERM', () => {
    console.log('⚠️ 收到 SIGTERM 信号，准备关闭服务...');
    server.close(() => {
        console.log('✅ 服务已关闭');
        process.exit(0);
    });
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ 未处理的 Promise 拒绝:', reason);
});

process.on('uncaughtException', (error) => {
    console.error('❌ 未捕获的异常:', error);
    process.exit(1);
});

// ============= 启动服务器 =============
const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Node.js 后端服务运行在 http://0.0.0.0:${PORT}`);
    console.log(`📋 错误处理系统已启用`);
    console.log(`🍪 Cookie 状态: ${Object.keys(current_cookies).length > 0 ? '已登录' : '未登录'}`);
});